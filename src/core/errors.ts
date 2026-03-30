export class OAuthError implements Error {
    name = "OAuthError";
    message: string;
    status: number;
    errorData: unknown[] = [];

    constructor (status: number, message: string, errorData?: unknown[]) {
        this.message = message ?? "OAuth Error"
        this.status = status;
        this.errorData = errorData || [];
    }
}


export class CarrierError implements Error {
    name = "CarrierError";
    message: string;
    status: number;
    errorData: unknown[] = [];

    constructor (status: number, message: string, errorData?: unknown[]) {
        this.message = message ?? "OAuth Error"
        this.status = status;
        this.errorData = errorData || [];
    }
}
