import type { UPSClientAuthParams, UPSClientAuthToken } from "../types/core";
import { OAuthError } from "./errors";
import type { HttpClient } from "../http/client";

export class UPSClientAuth {
    private client_id: string;
    private client_secret: string;
    private merchant_id: string | undefined;
    private httpClient: HttpClient;
    private UPS_Domain = process.env.UPS_Domain || "wwwcie.ups.com";
    private token: UPSClientAuthToken | undefined;

    constructor(httpClient: HttpClient, { client_id, client_secret, merchant_id }: UPSClientAuthParams) {
        this.httpClient = httpClient;
        this.client_id = client_id;
        this.client_secret = client_secret;
        this.merchant_id = merchant_id;
    }

    async getToken(): Promise<string> {
        if (this.token && this.token.expires_at > Date.now() + 5000) {
            return this.token.access_token;
        }

        try {
            const headers: Record<string, string> = {
                "Content-Type": "application/x-www-form-urlencoded",
                Authorization: "Basic " + Buffer.from(`${this.client_id}:${this.client_secret}`).toString("base64"),
            };
            if (this.merchant_id) {
                headers["x-merchant-id"] = this.merchant_id;
            }

            const response = await this.httpClient.post(
                `https://${this.UPS_Domain}/security/v1/oauth/token?grant_type=client_credentials`,
                {},
                headers
            );

            const data = response.data as { access_token: string; expires_in: number; refresh_count?: number };

            this.token = {
                access_token: data.access_token,
                expires_at: Date.now() + data.expires_in * 1000,
            };
            return data.access_token;
        } catch (error: unknown) {
            if (error instanceof OAuthError) {
                throw error;
            }
            const err = error as { response?: { status: number; data: { response?: { errors: unknown[] } } } };
            const errorData = err.response?.data?.response?.errors ?? [];
            if (err.response?.status === 429) {
                throw new OAuthError(429, "Rate Limited", errorData);
            }
            if (err.response?.status === 400) {
                throw new OAuthError(400, "Invalid Request", errorData);
            }
            if (err.response?.status === 401) {
                throw new OAuthError(401, "Invalid Client Credentials", errorData);
            }
            if (err.response?.status === 403) {
                throw new OAuthError(403, "Merchant Blocked", errorData);
            }
            throw new OAuthError(500, "Something Went wrong!", [
                { function: "UPSClientAuth -> getToken()" },
            ]);
        }
    }
}
