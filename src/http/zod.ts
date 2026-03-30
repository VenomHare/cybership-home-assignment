import z from "zod";


const Address = z.object({
    AddressLine: z.string(),
    City: z.string().optional(),
    StateProvinceCode: z.string().optional(),
    PostalCode: z.string().optional(),
    CountryCode: z.string().max(2).min(2)
})
const PackageDimensions = z.object({
    type: z.literal("dimensions"),
    unit: z.enum(["IN", "CM"]),
    length: z.number(),
    width: z.number(),
    height: z.number()
});

const PackageWeight = z.object({
    type: z.literal("weight"),
    unit: z.enum(["LBS", "KGS", "OZS"]),
    value: z.number()
});

const Package = z.object({
    type: z.string(),
    weight: PackageWeight,
    dimensions: PackageDimensions
});

export const RateRequestObject = z.object({
    from: Address,
    to: Address,
    package:Package,
    service_type: z.string().optional()
})