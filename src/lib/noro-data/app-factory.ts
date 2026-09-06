/**
 * App Factory is an internal caller of NORO Data — not the business case.
 * Generated apps must only ever receive a scoped `NORO_DATA_APP_KEY`, never
 * upstream provider tokens.
 */
export { createNoroDataClient } from "./sdk";
