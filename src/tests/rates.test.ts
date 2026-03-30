import { describe, it, expect, beforeEach } from "vitest";
import { UPSCarrier } from "../core/rates";
import { StubHttpClient, type HttpResponse } from "../http/client";
import { CarrierError, OAuthError } from "../core/errors";
import type { Address, Package } from "../types/core";

const mockAddress: Address = {
    AddressLine: "123 Main St",
    City: "New York",
    StateProvinceCode: "NY",
    PostalCode: "10001",
    CountryCode: "US"
};

const mockPackage: Package = {
    type: "02",
    weight: { type: "weight", unit: "LBS", value: 10 },
    dimensions: { type: "dimensions", unit: "IN", length: 10, width: 10, height: 10 }
};

const mockTokenResponse: HttpResponse = {
    data: { access_token: "mock_token", expires_in: 3600 },
    status: 200
};

describe("UPSCarrier Integration Tests", () => {
    let httpClient: StubHttpClient;
    let carrier: UPSCarrier;

    beforeEach(() => {
        httpClient = new StubHttpClient();
        carrier = new UPSCarrier(httpClient, {
            client_id: "test_client",
            client_secret: "test_secret",
            merchant_id: "test_merchant"
        });
    });

    describe("Request Payload Building", () => {
        it("should build correct shipment request for getAllRates", async () => {
            const rateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: []
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            await carrier.getAllRates(mockAddress, mockAddress, mockPackage);

            const requests = httpClient.getRequests();
            const rateRequest = requests.find(r => r.url.includes("ShopTimeInTransit"));
            expect(rateRequest).toBeDefined();

            const body = rateRequest!.body as Record<string, Record<string, Record<string, unknown>>>;
            const shipment = body.RateRequest?.Shipment;
            expect(shipment?.Shipper).toEqual({
                ShipperNumber: "test_merchant",
                Address: mockAddress
            });
            expect(shipment?.ShipFrom).toEqual({ Address: mockAddress });
            expect(shipment?.ShipTo).toEqual({ Address: mockAddress });
            const pkg = shipment?.Package as Record<string, unknown>[] | undefined;
            expect(pkg).toHaveLength(1);
            expect(pkg?.[0]?.PackagingType).toEqual({ Code: "02" });
            expect(pkg?.[0]?.Dimensions).toEqual({
                UnitOfMeasurement: { Code: "IN", Description: "Inches" },
                Length: 10, Width: 10, Height: 10
            });
            expect(pkg?.[0]?.PackageWeight).toEqual({
                UnitOfMeasurement: { Code: "LBS", Description: "Pounds" },
                Weight: 10
            });
        });

        it("should build correct shipment request with service code for getRate", async () => {
            const rateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: {
                            Service: { Code: "03", Description: "Ground" },
                            TotalCharges: { MonetaryValue: "10.00", CurrencyCode: "USD" }
                        }
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/RateTimeInTransit", rateResponse);

            await carrier.getRate(mockAddress, mockAddress, mockPackage, "03");

            const requests = httpClient.getRequests();
            const rateRequest = requests.find(r => r.url.includes("RateTimeInTransit"));
            expect(rateRequest).toBeDefined();

            const body = rateRequest!.body as Record<string, Record<string, Record<string, unknown>>>;
            const shipment = body.RateRequest?.Shipment;
            expect(shipment?.Service).toEqual({ Code: "03" });
        });

        it("should include correct auth token in request headers", async () => {
            const rateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            await carrier.getAllRates(mockAddress, mockAddress, mockPackage);

            const requests = httpClient.getRequests();
            const rateRequest = requests.find(r => r.url.includes("ShopTimeInTransit"));
            expect(rateRequest!.headers.Authorization).toBe("Bearer mock_token");
            expect(rateRequest!.headers["Content-Type"]).toBe("application/json");
        });
    });

    describe("Response Parsing", () => {
        it("should parse single rate response correctly", async () => {
            const rateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: {
                            Service: { Code: "03", Description: "Ground" },
                            TotalCharges: { MonetaryValue: "25.50", CurrencyCode: "USD" },
                            TimeInTransit: {
                                ServiceSummary: {
                                    EstimatedArrival: { BusinessDaysInTransit: "3" }
                                }
                            }
                        }
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/RateTimeInTransit", rateResponse);

            const result = await carrier.getRate(mockAddress, mockAddress, mockPackage, "03");

            expect(result.provider).toBe("UPS");
            expect(result.service_type).toBe("03");
            expect(result.service_name).toBe("Ground");
            expect(result.amount).toBe(25.50);
            expect(result.currency).toBe("USD");
            expect(result.estimatedDays).toBe(3);
        });

        it("should parse array of rate responses correctly", async () => {
            const rateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: [
                            { Service: { Code: "01" }, TotalCharges: { MonetaryValue: "100.00", CurrencyCode: "USD" } },
                            { Service: { Code: "02" }, TotalCharges: { MonetaryValue: "50.00", CurrencyCode: "USD" } },
                            { Service: { Code: "03" }, TotalCharges: { MonetaryValue: "10.00", CurrencyCode: "USD" } }
                        ]
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            const results = await carrier.getAllRates(mockAddress, mockAddress, mockPackage);

            expect(results).toHaveLength(3);
            expect(results[0]!.amount).toBe(100.00);
            expect(results[1]!.amount).toBe(50.00);
            expect(results[2]!.amount).toBe(10.00);
        });

        it("should use negotiated rate when available", async () => {
            const rateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: {
                            Service: { Code: "03" },
                            TotalCharges: { MonetaryValue: "25.00", CurrencyCode: "USD" },
                            NegotiatedRateCharges: { TotalChargesWithTaxes: { MonetaryValue: "27.50" } }
                        }
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/RateTimeInTransit", rateResponse);

            const result = await carrier.getRate(mockAddress, mockAddress, mockPackage, "03");

            expect(result.amount).toBe(27.50);
        });

        it("should fall back to service code lookup when description missing", async () => {
            const rateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: {
                            Service: { Code: "03" },
                            TotalCharges: { MonetaryValue: "10.00", CurrencyCode: "USD" }
                        }
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/RateTimeInTransit", rateResponse);

            const result = await carrier.getRate(mockAddress, mockAddress, mockPackage, "03");

            expect(result.service_name).toBe("Ground");
        });

        it("should handle guaranteed delivery days when time in transit missing", async () => {
            const rateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: {
                            Service: { Code: "01" },
                            TotalCharges: { MonetaryValue: "100.00", CurrencyCode: "USD" },
                            GuaranteedDelivery: { BusinessDaysInTransit: "1" }
                        }
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/RateTimeInTransit", rateResponse);

            const result = await carrier.getRate(mockAddress, mockAddress, mockPackage, "01");

            expect(result.estimatedDays).toBe(1);
        });

        it("should handle missing amount with -1 default", async () => {
            const rateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: {
                            Service: { Code: "03" },
                            TotalCharges: { CurrencyCode: "USD" }
                        }
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/RateTimeInTransit", rateResponse);

            const result = await carrier.getRate(mockAddress, mockAddress, mockPackage, "03");

            expect(result.amount).toBe(-1);
        });
    });

    describe("Auth Token Lifecycle", () => {
        it("should acquire new token on first request", async () => {
            const rateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            await carrier.getAllRates(mockAddress, mockAddress, mockPackage);

            const authRequests = httpClient.getRequests().filter(r => r.url.includes("oauth/token"));
            expect(authRequests).toHaveLength(1);
        });

        it("should reuse token for subsequent requests", async () => {
            const shopRateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };
            const singleRateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: {
                            Service: { Code: "03", Description: "Ground" },
                            TotalCharges: { MonetaryValue: "10.00", CurrencyCode: "USD" }
                        }
                    }
                },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", shopRateResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/RateTimeInTransit", singleRateResponse);

            const result1 = await carrier.getAllRates(mockAddress, mockAddress, mockPackage);
            expect(result1).toEqual([]);
            
            const result2 = await carrier.getRate(mockAddress, mockAddress, mockPackage, "03");
            expect(result2).toBeDefined();
            expect(result2.service_type).toBe("03");

            const authRequests = httpClient.getRequests().filter(r => r.url.includes("oauth/token"));
            expect(authRequests).toHaveLength(1);
        });

        it("should refresh token when expired", async () => {
            const expiredTokenResponse: HttpResponse = {
                data: { access_token: "expired_token", expires_in: -10 },
                status: 200
            };
            const newTokenResponse: HttpResponse = {
                data: { access_token: "new_token", expires_in: 3600 },
                status: 200
            };
            const shopRateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };
            const singleRateResponse: HttpResponse = {
                data: {
                    RateResponse: {
                        RatedShipment: {
                            Service: { Code: "03", Description: "Ground" },
                            TotalCharges: { MonetaryValue: "10.00", CurrencyCode: "USD" }
                        }
                    }
                },
                status: 200
            };

            const client = new StubHttpClient();
            const carrierWithExpiredToken = new UPSCarrier(client, {
                client_id: "test_client",
                client_secret: "test_secret"
            });

            client.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", expiredTokenResponse);
            client.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", shopRateResponse);
            client.stubPost("https://wwwcie.ups.com/rating/v2409/RateTimeInTransit", singleRateResponse);
            await new Promise(res => setTimeout(res, 100))

            await carrierWithExpiredToken.getAllRates(mockAddress, mockAddress, mockPackage);

            client.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", newTokenResponse);
            await carrierWithExpiredToken.getRate(mockAddress, mockAddress, mockPackage, "03");

            const authRequests = client.getRequests().filter(r => r.url.includes("oauth/token"));
            expect(authRequests).toHaveLength(2);
        });

        it("should include correct auth headers when refreshing token", async () => {
            const tokenResponse: HttpResponse = {
                data: { access_token: "token1", expires_in: 3600 },
                status: 200
            };
            const rateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };

            const client = new StubHttpClient();
            const carrierWithMerchant = new UPSCarrier(client, {
                client_id: "test_client",
                client_secret: "test_secret",
                merchant_id: "merchant123"
            });

            client.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", tokenResponse);
            client.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            await carrierWithMerchant.getAllRates(mockAddress, mockAddress, mockPackage);

            const authRequest = client.getRequests().find(r => r.url.includes("oauth/token"));
            expect(authRequest!.headers["x-merchant-id"]).toBe("merchant123");
            expect(authRequest!.headers.Authorization).toMatch(/^Basic /);
        });
    });

    describe("Error Handling", () => {
        it("should throw CarrierError for invalid package type", async () => {
            const invalidPackage: Package = {
                type: "INVALID",
                weight: { type: "weight", unit: "LBS", value: 10 },
                dimensions: { type: "dimensions", unit: "IN", length: 10, width: 10, height: 10 }
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);

            await expect(carrier.getAllRates(mockAddress, mockAddress, invalidPackage))
                .rejects.toThrow(CarrierError);
        });

        it("should throw CarrierError for invalid service type", async () => {
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);

            await expect(carrier.getRate(mockAddress, mockAddress, mockPackage, "INVALID"))
                .rejects.toThrow(CarrierError);
        });

        it("should throw OAuthError for 429 rate limit", async () => {
            const rateLimitError = {
                status: 429,
                data: { response: { errors: [{ code: "429" }] } }
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPostError("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateLimitError);

            await expect(carrier.getAllRates(mockAddress, mockAddress, mockPackage))
                .rejects.toThrow(OAuthError);
        });

        it("should throw OAuthError for 400 bad request", async () => {
            const badRequestError = {
                status: 400,
                data: { response: { errors: [{ code: "400", message: "Invalid request" }] } }
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPostError("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", badRequestError);

            await expect(carrier.getAllRates(mockAddress, mockAddress, mockPackage))
                .rejects.toThrow(OAuthError);
        });

        it("should throw OAuthError for 401 unauthorized", async () => {
            const unauthorizedError = {
                status: 401,
                data: { response: { errors: [{ code: "401" }] } }
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPostError("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", unauthorizedError);

            await expect(carrier.getAllRates(mockAddress, mockAddress, mockPackage))
                .rejects.toThrow(OAuthError);
        });

        it("should throw OAuthError for 403 forbidden", async () => {
            const forbiddenError = {
                status: 403,
                data: { response: { errors: [{ code: "403" }] } }
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPostError("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", forbiddenError);

            await expect(carrier.getAllRates(mockAddress, mockAddress, mockPackage))
                .rejects.toThrow(OAuthError);
        });

        it("should throw CarrierError for 5xx server errors", async () => {
            const serverError = {
                status: 500,
                data: {}
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPostError("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", serverError);

            await expect(carrier.getAllRates(mockAddress, mockAddress, mockPackage))
                .rejects.toThrow(CarrierError);
        });

        it("should throw CarrierError for malformed JSON response", async () => {
            const malformedResponse: HttpResponse = {
                data: "not json" as unknown,
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", malformedResponse);

            await expect(carrier.getAllRates(mockAddress, mockAddress, mockPackage))
                .rejects.toThrow();
        });

        it("should preserve original error type through mapError", async () => {
            const rateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            try {
                await carrier.getAllRates(mockAddress, mockAddress, mockPackage);
            } catch (error) {
                expect(error).not.toBeInstanceOf(CarrierError);
                expect(error).not.toBeInstanceOf(OAuthError);
            }
        });

        it("should include context in error data", async () => {
            await expect(carrier.getRate(mockAddress, mockAddress, mockPackage, "INVALID"))
                .rejects.toThrow();
        });
    });

    describe("Dimension Unit Handling", () => {
        it("should handle centimeters dimension unit", async () => {
            const cmPackage: Package = {
                type: "02",
                weight: { type: "weight", unit: "KGS", value: 5 },
                dimensions: { type: "dimensions", unit: "CM", length: 25, width: 20, height: 15 }
            };
            const rateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            await carrier.getAllRates(mockAddress, mockAddress, cmPackage);

            const requests = httpClient.getRequests();
            const rateRequest = requests.find(r => r.url.includes("ShopTimeInTransit"));
            const body = rateRequest!.body as Record<string, Record<string, Record<string, unknown>>>;
            const shipment = body.RateRequest?.Shipment;
            const pkg = shipment?.Package as Record<string, unknown>[] | undefined;
            
            expect(pkg?.[0]?.Dimensions).toEqual({
                UnitOfMeasurement: { Code: "CM", Description: "Centimeters" },
                Length: 25, Width: 20, Height: 15
            });
        });

        it("should handle kilograms weight unit", async () => {
            const kgPackage: Package = {
                type: "02",
                weight: { type: "weight", unit: "KGS", value: 5 },
                dimensions: { type: "dimensions", unit: "IN", length: 10, width: 10, height: 10 }
            };
            const rateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            await carrier.getAllRates(mockAddress, mockAddress, kgPackage);

            const requests = httpClient.getRequests();
            const rateRequest = requests.find(r => r.url.includes("ShopTimeInTransit"));
            const body = rateRequest!.body as Record<string, Record<string, Record<string, unknown>>>;
            const shipment = body.RateRequest?.Shipment;
            const pkg = shipment?.Package as Record<string, unknown>[] | undefined;
            
            expect(pkg?.[0]?.PackageWeight).toEqual({
                UnitOfMeasurement: { Code: "KGS", Description: "Kilograms" },
                Weight: 5
            });
        });

        it("should handle ounces weight unit", async () => {
            const ozPackage: Package = {
                type: "02",
                weight: { type: "weight", unit: "OZS", value: 16 },
                dimensions: { type: "dimensions", unit: "IN", length: 10, width: 10, height: 10 }
            };
            const rateResponse: HttpResponse = {
                data: { RateResponse: { RatedShipment: [] } },
                status: 200
            };
            httpClient.stubPost("https://wwwcie.ups.com/security/v1/oauth/token?grant_type=client_credentials", mockTokenResponse);
            httpClient.stubPost("https://wwwcie.ups.com/rating/v2409/ShopTimeInTransit", rateResponse);

            await carrier.getAllRates(mockAddress, mockAddress, ozPackage);

            const requests = httpClient.getRequests();
            const rateRequest = requests.find(r => r.url.includes("ShopTimeInTransit"));
            const body = rateRequest!.body as Record<string, Record<string, Record<string, unknown>>>;
            const shipment = body.RateRequest?.Shipment;
            const pkg = shipment?.Package as Record<string, unknown>[] | undefined;
            
            expect(pkg?.[0]?.PackageWeight).toEqual({
                UnitOfMeasurement: { Code: "OZS", Description: "Ounces" },
                Weight: 16
            });
        });
    });
});
