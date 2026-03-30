import { UPSServiceTypeMap, type Address, type Package, type UPSClientAuthParams, type CarrierRateResponse, type UPSCarrierRateResponse, UPSPackageTypeMap } from "../types/core";
import { CarrierError, OAuthError } from "./errors";
import { UPSClientAuth } from "./auth";
import type { HttpClient } from "../http/client";

export abstract class BaseCarrier {
    abstract getAllRates(from: Address, to: Address, freight: Package): Promise<CarrierRateResponse[]>;
    abstract getRate(from: Address, to: Address, freight: Package, service_type: string): Promise<CarrierRateResponse>;
}

export class UPSCarrier implements BaseCarrier {

    private auth: UPSClientAuth;
    private httpClient: HttpClient;
    private merchant_id: string | undefined;
    private UPS_Domain = process.env.UPS_Domain || "wwwcie.ups.com";
    private UPS_Version = "v2409";

    constructor(httpClient: HttpClient, { client_id, client_secret, merchant_id }: UPSClientAuthParams) {
        this.httpClient = httpClient;
        this.auth = new UPSClientAuth(httpClient, { client_id, client_secret, merchant_id });
        this.merchant_id = merchant_id;
    }

    private buildShipmentRequest(from: Address, to: Address, freight: Package, serviceCode?: string): object {
        const shipment: Record<string, unknown> = {
            Shipper: {
                ShipperNumber: this.merchant_id,
                Address: from
            },
            ShipFrom: {
                Address: from
            },
            ShipTo: {
                Address: to
            },
            Package: [{
                PackagingType: {
                    Code: freight.type
                },
                Dimensions: {
                    UnitOfMeasurement: {
                        Code: freight.dimensions.unit,
                        Description: freight.dimensions.unit === "IN" ? "Inches" : "Centimeters"
                    },
                    Length: freight.dimensions.length,
                    Width: freight.dimensions.width,
                    Height: freight.dimensions.height
                },
                PackageWeight: {
                    UnitOfMeasurement: {
                        Code: freight.weight.unit,
                        Description: freight.weight.unit === "LBS"
                            ? "Pounds"
                            : freight.weight.unit === "KGS"
                                ? "Kilograms"
                                : freight.weight.unit === "OZS"
                                    ? "Ounces"
                                    : ""
                    },
                    Weight: freight.weight.value
                }
            }]
        };

        if (serviceCode) {
            shipment.Service = { Code: serviceCode };
        }

        return {
            RateRequest: {
                Request: {
                    TransactionReference: {
                        CustomerContext: "",
                    }
                },
                Shipment: shipment
            }
        };
    }

    async getAllRates(from: Address, to: Address, freight: Package): Promise<UPSCarrierRateResponse[]> {
        try {
            const token = await this.auth.getToken();

            if (!(freight.type in UPSPackageTypeMap)) {
                throw new CarrierError(400, "Invalid Package Type", [{
                    function: "UPSCarrier -> getAllRate()",
                }]);
            }

            const body = this.buildShipmentRequest(from, to, freight);

            const response = await this.httpClient.post(
                `https://${this.UPS_Domain}/rating/${this.UPS_Version}/ShopTimeInTransit`,
                body,
                {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                }
            );

            const data: any = response.data;
            const shipmentsRaw = data.RateResponse.RatedShipment;

            const shipments = Array.isArray(shipmentsRaw)
                ? shipmentsRaw
                : [shipmentsRaw];

            return shipments.map((ratedShipment) => this.parseRateResponse(ratedShipment));
        } catch (error) {
            throw this.mapError(error, "UPSCarrier -> getAllRate()");
        }
    }

    async getRate(from: Address, to: Address, freight: Package, service_type: string): Promise<UPSCarrierRateResponse> {
        try {
            const token = await this.auth.getToken();

            if (!(service_type in UPSServiceTypeMap)) {
                throw new CarrierError(400, "Invalid Service Type", [{
                    function: "UPSCarrier -> getRate()",
                }]);
            }

            if (!(freight.type in UPSPackageTypeMap)) {
                throw new CarrierError(400, "Invalid Package Type", [{
                    function: "UPSCarrier -> getRate()",
                }]);
            }

            const body = this.buildShipmentRequest(from, to, freight, service_type);

            const response = await this.httpClient.post(
                `https://${this.UPS_Domain}/rating/${this.UPS_Version}/RateTimeInTransit`,
                body,
                {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                }
            );

            const data = response.data as { RateResponse: { RatedShipment: unknown[] | unknown } };
            const shipmentsRaw = data.RateResponse.RatedShipment;

            const shipment = Array.isArray(shipmentsRaw)
                ? shipmentsRaw[0]
                : shipmentsRaw;

            return this.parseRateResponse(shipment);
        } catch (error) {
            throw this.mapError(error, "UPSCarrier -> getRate()");
        }
    }

    private parseRateResponse(ratedShipment: any): UPSCarrierRateResponse {
        const estimatedDays =
            ratedShipment.TimeInTransit?.ServiceSummary?.EstimatedArrival?.BusinessDaysInTransit
            ?? ratedShipment.GuaranteedDelivery?.BusinessDaysInTransit
            ?? null;

        const amount =
            ratedShipment.NegotiatedRateCharges?.TotalChargesWithTaxes?.MonetaryValue
            ?? ratedShipment.TotalChargesWithTaxes?.MonetaryValue
            ?? ratedShipment.TotalCharges?.MonetaryValue;

        return {
            provider: "UPS",
            service_type: ratedShipment.Service?.Code ?? "",
            service_name:
                ratedShipment.Service?.Description
                ?? UPSServiceTypeMap[ratedShipment.Service?.Code ?? ""]
                ?? "unknown",
            amount: amount ? parseFloat(amount) : -1,
            currency: ratedShipment.TotalCharges?.CurrencyCode ?? "USD",
            estimatedDays: estimatedDays ? parseInt(estimatedDays) : -1
        };
    }

    private mapError(error: unknown, context: string): CarrierError | OAuthError {
        if (error instanceof CarrierError || error instanceof OAuthError) {
            return error;
        }
        const err = error as { status?: number; data?: { response?: { errors?: unknown[] } } };
        if (err.status === 429) {
            throw new OAuthError(429, "Rate Limited", err.data?.response?.errors);
        }
        if (err.status === 400) {
            throw new OAuthError(400, "Invalid Request", err.data?.response?.errors);
        }
        if (err.status === 401) {
            throw new OAuthError(401, "Invalid Code", err.data?.response?.errors);
        }
        if (err.status === 403) {
            throw new OAuthError(403, "Invalid Client Credentials", err.data?.response?.errors);
        }
        throw new CarrierError(500, "Invalid Error", [{ function: context }]);
    }
}
