export function commerceFailure(error:unknown){
 const message=String(error);
 if(/CURRENCY_CONFLICT/.test(message))return{code:'CURRENCY_CONFLICT',retryable:false};
 if(/CURRENCY_UNAVAILABLE/.test(message))return{code:'CURRENCY_UNAVAILABLE',retryable:false};
 if(/invalid store|identity alias|store mapping|Shopify public evidence missing|Conflicting ingest|Invalid observation evidence/i.test(message))return{code:'INVALID_SOURCE_OR_MAPPING',retryable:false};
 if(/HTTP (400|404|410)\b/i.test(message))return{code:'PUBLIC_CATALOG_UNAVAILABLE',retryable:false};
 if(error instanceof SyntaxError||/invalid_type|Repeated\/overlapping public product pagination/.test(message))return{code:'INVALID_PUBLIC_CATALOG',retryable:false};
 if(/expired transaction|Transaction already closed/.test(message))return{code:'TRANSACTION_EXPIRED',retryable:true};
 if(/Unable to start.*transaction|pool.*timeout/i.test(message))return{code:'POOL_EXHAUSTION',retryable:true};
 if(/Engine|Transaction not found/.test(message))return{code:'ENGINE_ERROR',retryable:true};
 if(/ENOTFOUND|network|timeout|fetch failed|HTTP 5\d\d/i.test(message))return{code:'TRANSIENT_PUBLIC_FETCH',retryable:true};
 return{code:'OBSERVATION_FAILED',retryable:true}; // Unknown failures remain visible and bounded at MAX_ATTEMPTS.
}
