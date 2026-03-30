import dotenv from "dotenv";
import express, { type Request, type Response } from "express";
import cors from "cors";
import { UPSCarrier } from "../core/rates";
import { RateRequestObject } from "./zod";
import { UPSPackageTypeMap, UPSServiceTypeMap } from "../types/core";
import { CarrierError, OAuthError } from "../core/errors";
import { AxiosHttpClient } from "./client";
dotenv.config();


const app = express()
app.use(cors())
app.use(express.json());
app.use((req, res, next) => {
    console.log(`${req.method} ${req.url} ${JSON.stringify(req.body)}`);
    next();
})

const httpClient = new AxiosHttpClient();
const UPS = new UPSCarrier(httpClient, {
    client_id: process.env.UPS_CLIENT_ID!,
    client_secret: process.env.UPS_CLIENT_SECRET!,
    merchant_id: process.env.UPS_MERCHANT_ID
})

function sendSuccessResponse(res: Response, data: object, status?: number) {
    res.status(status ?? 200).json({
        success: true,
        data
    })
    return
}

function sendFailureResponse(res: Response, error: string, status?: number) {
    res.status(status ?? 500).json({
        success: false,
        error
    })
    return
}


app.post("/ups/rates", async (req, res) => {
    try {
        const { data, success } = RateRequestObject.safeParse(req.body);
        if (!success) {
            sendFailureResponse(res, "Invalid Input", 400);
            return;
        }
        if (!(data.package.type in UPSPackageTypeMap)) {
            sendFailureResponse(res, "Invalid Package Type", 400);
            return
        }
        if (data.service_type && !(data.service_type in UPSServiceTypeMap)) {
            sendFailureResponse(res, "Invalid Service Type", 400);
            return
        }

        if (data.service_type) {
            const rate = await UPS.getRate(data.from, data.to, data.package, data.service_type);
            sendSuccessResponse(res, rate, 200);
        }
        else {
            const rates = await UPS.getAllRates(data.from, data.to, data.package);
            sendSuccessResponse(res, rates, 200);
        }

    }
    catch (err: any) {
        if (err instanceof CarrierError || err instanceof OAuthError) {
            sendFailureResponse(res, err.message, err.status);
            return;
        }
        console.error("Internal Server Error:", err);
        sendFailureResponse(res, "Internal Server Error", 500);
    }
})

app.listen(3000, () => {
    console.log("Server Running on port 3000");
})