export function observedCurrency(rows:{currency:string|null;currencyStatus?:string|null;evidenceIds:string[]}[]){
 const values=[...new Set(rows.map(r=>r.currency).filter((c):c is string=>!!c&&/^[A-Z]{3}$/.test(c)))].sort();
 const conflict=rows.some(r=>r.currencyStatus==='CURRENCY_CONFLICT')||values.length>1;
 return {status:conflict?'CONFLICTING':values.length===1?'RESOLVED':'UNKNOWN',values,evidenceIds:[...new Set(rows.filter(r=>r.currency&&values.includes(r.currency)).flatMap(r=>r.evidenceIds))],scope:'EXPLICIT_OBSERVED_PRICE_UNITS',unknownRows:rows.filter(r=>!r.currency||r.currencyStatus==='CURRENCY_UNAVAILABLE').length};
}
