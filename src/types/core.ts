
export interface CarrierRateResponse {
    provider: string;
    service_type: string;
    service_name: string;
    amount: number;
    currency: string;
    estimatedDays: number;
}
export interface UPSClientAuthParams {
    client_id: string,
    client_secret: string,
    merchant_id?: string
}

export interface UPSCarrierRateResponse {
    provider: "UPS";
    service_type: string;
    service_name: string;
    amount: number;
    currency: string;
    estimatedDays: number;
}
export interface UPSClientAuthToken {
    access_token: string,
    expires_at: number
}

export interface Address {
    AddressLine: string,
    StateProvinceCode?: string,
    PostalCode?: string
    City?: string
    CountryCode: string // need to add zod Validation
}

export interface PackageDimensions{
    type: "dimensions",
    unit: "IN"|"CM",
    length: number,
    width: number,
    height: number
}

export interface PackageWeight {
    type: "weight",
    unit: "LBS" | "KGS" | "OZS",
    value: number
}

export interface Package {
    type: string,
    weight: PackageWeight,
    dimensions: PackageDimensions
}

export const UPSServiceTypeMap: { [key: string]: string } = {
    '01': 'Next Day Air',
    '02': '2nd Day Air',
    '03': 'Ground',
    '12': '3 Day Select',
    '13': 'Next Day Air Saver',
    '14': 'UPS Next Day Air Early',
    '59': '2nd Day Air A.M.',
    '75': 'UPS Heavy Goods',
    '07': 'Worldwide Express',
    '08': 'Worldwide Expedited',
    '11': 'Standard',
    '54': 'Worldwide Express Plus',
    '65': 'Saver',
    '96': 'UPS Worldwide Express Freight',
    '71': 'UPS Worldwide Express Freight Midday'
};

export const UPSPackageTypeMap: { [key: string]: string } = {
    '00': 'UNKNOWN',
    '01': 'UPS Letter',
    '02': 'Package',
    '03': 'Tube',
    '04': 'Pak',
    '21': 'Express Box',
    '24': '25KG Box',
    '25': '10KG Box',
    '30': 'Pallet',
    '2a': 'Small Express Box',
    '2b': 'Medium Express Box',
    '2c': 'Large Express Box'
};