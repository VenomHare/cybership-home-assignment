# Cybership Home Assignment 
<i>By [Sarthak Kadam](https://github.com/VenomHare)</i>

## Initial Approach
- The Problem Statement clearly mentions modularity and future scope of adding 
additional carriers, which makes me think of using Base Classes and Implemented Classes for Carriers which make them easy to extend for future scope.  
![image](https://image2url.com/r2/default/images/1774854081572-330047dc-003a-4265-bb30-acc353ccb4ec.png)

- For OAuth I will stick to same approach of creating a base OAuthProvider with UPSOAuthProvider as Implemented Class.

- Since Problem Statement doesn't mentions any Tech Stack for this Assignment, I'll use Express for HTTP Layer Wrapper. But Core Logic and Code itself will **reuseable** in any Framework.

- For Validation I will be using Zod 
- The Tests will be written in Vitest

This is the Initial Plan, but it can change according to requirements
