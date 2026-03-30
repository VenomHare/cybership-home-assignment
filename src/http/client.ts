import axios, { AxiosError, type AxiosResponse } from "axios";

export interface HttpResponse {
  data: unknown;
  status: number;
}

export interface HttpClient {
  post(url: string, body: unknown, headers: Record<string, string>): Promise<HttpResponse>;
  get(url: string, headers: Record<string, string>): Promise<HttpResponse>;
}

export class AxiosHttpClient implements HttpClient {
  async post(url: string, body: unknown, headers: Record<string, string>): Promise<HttpResponse> {
    const response: AxiosResponse = await axios.post(url, body, { headers });
    return { data: response.data, status: response.status };
  }

  async get(url: string, headers: Record<string, string>): Promise<HttpResponse> {
    const response: AxiosResponse = await axios.get(url, { headers });
    return { data: response.data, status: response.status };
  }
}

export class StubHttpClient implements HttpClient {
  private responses: Map<string, HttpResponse> = new Map();
  private errorResponses: Map<string, { status: number; data: unknown }> = new Map();
  private requests: { url: string; body?: unknown; headers: Record<string, string> }[] = [];

  stubPost(url: string, response: HttpResponse): void {
    this.responses.set(`POST:${url}`, response);
  }

  stubGet(url: string, response: HttpResponse): void {
    this.responses.set(`GET:${url}`, response);
  }

  stubPostError(url: string, error: { status: number; data: unknown }): void {
    this.errorResponses.set(`POST:${url}`, error);
  }

  stubGetError(url: string, error: { status: number; data: unknown }): void {
    this.errorResponses.set(`GET:${url}`, error);
  }

  getRequests() {
    return this.requests;
  }

  clear(): void {
    this.responses.clear();
    this.errorResponses.clear();
    this.requests = [];
  }

  async post(url: string, body: unknown, headers: Record<string, string>): Promise<HttpResponse> {
    this.requests.push({ url, body, headers });
    const key = `POST:${url}`;
    const errorResponse = this.errorResponses.get(key);
    if (errorResponse) {
      const err = new Error("Request failed") as Error & { status: number; data: unknown; response?: { status: number; data: unknown } };
      err.status = errorResponse.status;
      err.data = errorResponse.data;
      err.response = { status: errorResponse.status, data: errorResponse.data };
      throw err;
    }
    const response = this.responses.get(key);
    if (!response) {
      throw new StubNotFoundError(url, "POST");
    }
    return response;
  }

  async get(url: string, headers: Record<string, string>): Promise<HttpResponse> {
    this.requests.push({ url, headers });
    const key = `GET:${url}`;
    const errorResponse = this.errorResponses.get(key);
    if (errorResponse) {
      const err = new Error("Request failed") as Error & { status: number; data: unknown; response?: { status: number; data: unknown } };
      err.status = errorResponse.status;
      err.data = errorResponse.data;
      err.response = { status: errorResponse.status, data: errorResponse.data };
      throw err;
    }
    const response = this.responses.get(key);
    if (!response) {
      throw new StubNotFoundError(url, "GET");
    }
    return response;
  }
}

export class StubNotFoundError extends Error {
  constructor(url: string, method: string) {
    super(`Stub not found for ${method} ${url}`);
    this.name = "StubNotFoundError";
  }
}
