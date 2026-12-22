// Core's GraphQL address. Despite the variable's name it must point at Core:
// the gateway only serves member queries so far.
export const GRAPHQL_URL = process.env.NEXT_PUBLIC_GATEWAY_URL || "http://localhost:3001/graphql";
