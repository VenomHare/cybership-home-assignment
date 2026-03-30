# Cybership Home Assignment 
<i>By [Sarthak Kadam](https://github.com/VenomHare)</i>

## Approach
- The Problem Statement clearly mentions modularity and future scope of adding 
additional carriers, which makes me think of using Base Classes and Implemented Classes for Carriers which make them easy to extend for future scope.  
![image](/images/init_basecarrier.png)

- For OAuth I will stick to same approach of creating a base OAuthProvider with UPSOAuthProvider as Implemented Class.

- Since Problem Statement doesn't mentions any Tech Stack for this Assignment, I'll use Express for HTTP Layer Wrapper. But Core Logic and Code itself will **reuseable** in any Framework.

- For Validation I will be using Zod 
- The Tests will be written in Vitest

This is the Initial Plan, but it can change according to requirements

## Setup Instructions
- Clone the Repository `git clone https://github.com/VenomHare/cybership-home-assignment`
- Install Dependenicies `bun install` or `npm install`
- Run Tests `bun test` or `npm run test`

## Files
1. `/core/auth.ts` - contains Auth Classes for derving/caching client-credentials
2. `/core/error.ts` - contains custom error classes for Error Handling
3. `/core/rates.ts` - contains the Core logic of getting rates 
4. `/http/server.ts` - contains the express server which uses the UPSCarrier Class to serve rates data
5. `/http/client.ts` - contains the Stub and actual HTTP clients made for testing purposes
6. `/http/zod.ts` - contains the Zod Validation Objects
7. `/types/core.ts` - contains types for the whole project
8. `/tests/rates.test.ts` - contains end to end tests for the assignment

## Workflow 
### `/core/rates.ts` 
This has two classes 
- `BaseCarrier`
- `UPSCarrier` (which implements BaseCarrier)

In future, while adding new Carrier option we can create new class which implements our base class 
for eg.`FEDXCarrier`

#### BaseCarrier
It has two abstract methods 
1. getRate - get rate for package of a specific service type 
2. getAllRates - get rate for package of all service types

#### UPSCarrer
It implements both the function from base class but also uses it's own helper methods
1. `buildShipmentRequest` - Creates UPS compatable body from user input
2. `parseRateResponse` - Creates User friendly response from UPS response
3. `mapError` - It helps throwing correct error for Error Handling


## Final Note
The logic for caching auth token is not the best and can be improved also I think multiple things can be made simpler. But other than that I learnt so much about UPS, Shipping and other things from this assignment. Also this was my first time interacting with UPS API, so there might be some logical here or there. 