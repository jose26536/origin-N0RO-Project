import type { DetectionFact, Evidence } from './types';
export interface CommerceDetector { readonly id:string; detect(evidence:Evidence[]):DetectionFact[] }
const fact=(kind:DetectionFact['kind'],value:string,e:Evidence,signature:string,rule:string,confidence=0.95):DetectionFact=>({kind,detected:true,value,evidence:{evidenceId:e.id,signature:signature.slice(0,300)},method:'PUBLIC_SOURCE_SIGNATURE',confidence,rule_id:rule,rule_version:1});
const scripts=(body:string)=>[...body.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi)].map(m=>m[0]).join('\n');
export class SignatureDetector implements CommerceDetector {
 readonly id='commerce-public-signatures-v1';
 detect(evidence:Evidence[]){const out:DetectionFact[]=[];
  for(const e of evidence){const html=e.contentType.includes('html')||/^\s*<!doctype|<html/i.test(e.body);const active=html?scripts(e.body):'';
   const platform=/(?:Shopify\.shop\s*=\s*["'][\w-]+\.myshopify\.com|cdn\.shopify\.com\/|<meta[^>]+name=["']shopify)/i.exec(e.body);if(platform)out.push(fact('platform','Shopify',e,platform[0],'shopify-html',0.9));
   if(html){
    const theme=/Shopify\.theme\s*=\s*(\{[^;\n]+\})/.exec(active);if(theme)try{const data=JSON.parse(theme[1]);if(typeof data.name==='string'&&data.name.trim())out.push(fact('theme',data.name+(typeof data.theme_store_id==='number'?` (theme_store_id=${data.theme_store_id})`:''),e,theme[0],'shopify-theme-config',0.99));if(typeof data.version==='string')out.push(fact('theme',`version:${data.version}`,e,theme[0],'shopify-theme-version',0.99));}catch{/* Unsupported JavaScript is never evaluated. */}
    const rules:[string,RegExp][]=[['Klaviyo',/(?:https?:)?\/\/(?:static|a)\.klaviyo\.com\/[\w/?=.&%-]*/i],['Yotpo',/(?:https?:)?\/\/(?:static|cdn-widgets)\.yotpo\.com\/[\w/?=.&%-]*/i],['Gorgias',/(?:https?:)?\/\/[^"'\s<>]*gorgias\.chat\/[\w/?=.&%-]*/i],['Recharge',/(?:https?:)?\/\/[^"'\s<>]*recharge(?:apps|payments)\.com\/[\w/?=.&%-]*/i],['Judge.me',/(?:https?:)?\/\/[^"'\s<>]*judge\.me\/[\w/?=.&%-]*/i],['Loox',/(?:https?:)?\/\/[^"'\s<>]*loox\.io\/[\w/?=.&%-]*/i],['langify',/(?:https?:)?\/\/[^"'\s<>]*langify[^"'\s<>]*\.js/i]];
    for(const [name,rule]of rules){const match=rule.exec(active);if(match)out.push(fact('app',name,e,match[0],`app-${name.toLowerCase().replace(/\W/g,'')}`,0.95));}
    for(const[name,rule]of [['Meta Pixel',/fbq\(\s*["']init["']\s*,\s*["']\d+["']/i],['TikTok Pixel',/ttq\.load\(\s*["'][A-Z0-9]+["']/i],['Google Analytics',/gtag\(\s*["']config["']\s*,\s*["'](?:G-|UA-)[\w-]+["']/i],['Google Ads',/gtag\(\s*["']config["']\s*,\s*["']AW-\d+["']/i]]as const){const match=rule.exec(active);if(match)out.push(fact('pixel',name,e,match[0],`pixel-${name.toLowerCase().replace(/\W/g,'')}`,0.98));}
    const lang=/<html\b[^>]*\blang=["']([a-z]{2,3}(?:-[a-z0-9]+)*)["']/i.exec(e.body);if(lang)out.push(fact('language',lang[1],e,lang[0],'html-lang',0.99));
    for(const m of e.body.matchAll(/hreflang=["']([a-z]{2,3}(?:-[a-z0-9]+)*)["']/gi))if(m[1]!=='x-default')out.push(fact('language',m[1],e,m[0],'html-hreflang',0.95));
    const currency=/Shopify\.currency\s*=\s*\{[^}]*["']?active["']?\s*:\s*["']([A-Z]{3})["']/.exec(active)??/Shopify\.currency\s*=\s*["']([A-Z]{3})["']/.exec(active);if(currency)out.push(fact('currency',currency[1],e,currency[0],'shopify-currency',0.99));
    for(const m of active.matchAll(/ShopifyAnalytics\.meta\s*=\s*/g)){
     const text=active.slice(m.index!+m[0].length);let level=0,quoted=false,escaped=false;
     if(text[0]==='{')for(let i=0;i<Math.min(text.length,200000);i++){const char=text[i];if(quoted){if(escaped)escaped=false;else if(char==='\\')escaped=true;else if(char==='"')quoted=false;}else if(char==='"')quoted=true;else if(char==='{')level++;else if(char==='}'&&--level===0){try{const meta=JSON.parse(text.slice(0,i+1));if(typeof meta.currency==='string'&&/^[A-Z]{3}$/.test(meta.currency))out.push(fact('currency',meta.currency,e,`ShopifyAnalytics.meta.currency:${meta.currency}`,'shopify-analytics-meta-currency',0.99));}catch{}break;}}
    }
    for(const m of active.matchAll(/ShopifyAnalytics\.meta\.currency\s*=\s*["']([A-Z]{3})["']/g))out.push(fact('currency',m[1],e,m[0],'shopify-analytics-currency',0.99));
    for(const m of e.body.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi))try{
      const visit=(value:unknown,depth=0):void=>{if(depth>12||!value||typeof value!=='object')return;if(Array.isArray(value)){value.forEach(v=>visit(v,depth+1));return;}const row=value as Record<string,unknown>;if((row['@type']==='Offer'||row['@type']==='AggregateOffer')&&typeof row.priceCurrency==='string'&&/^[A-Z]{3}$/.test(row.priceCurrency))out.push(fact('currency',row.priceCurrency,e,JSON.stringify({type:row['@type'],priceCurrency:row.priceCurrency}),'jsonld-offer-currency',0.98));for(const child of Object.values(row))visit(child,depth+1);};visit(JSON.parse(m[1]));
    }catch{/* Structured data is parsed, never evaluated. */}
    for(const m of e.body.matchAll(/<meta\b[^>]*>/gi))if(/(?:product:price:currency|og:price:currency)/i.test(m[0])){const value=/content=["']([A-Z]{3})["']/.exec(m[0]);if(value)out.push(fact('currency',value[1],e,m[0],'html-price-currency',0.98));}
   }else if(e.contentType.includes('json'))try{const data=JSON.parse(e.body);if(typeof data.currency==='string'&&/^[A-Z]{3}$/.test(data.currency))out.push(fact('currency',data.currency,e,`currency:${data.currency}`,'public-json-currency',0.99));}catch{/* Malformed source yields no detection. */}
  }return [...new Map(out.map(d=>[`${d.kind}:${d.value}`,d])).values()];
 }
}
export function detectPublicTechnology(evidence:Evidence[]){return new SignatureDetector().detect(evidence);}
// Providers can replace individual detector kinds without replacing the complete layer.
class KindDetector implements CommerceDetector {
 constructor(readonly id:string,private kind:DetectionFact['kind']){}
 detect(evidence:Evidence[]){return new SignatureDetector().detect(evidence).filter(d=>d.kind===this.kind);}
}
export class ThemeDetector extends KindDetector {constructor(){super('commerce-theme-v1','theme');}}
export class AppDetector extends KindDetector {constructor(){super('commerce-app-v1','app');}}
export class PixelDetector extends KindDetector {constructor(){super('commerce-pixel-v1','pixel');}}
export class CurrencyDetector extends KindDetector {constructor(){super('commerce-currency-v1','currency');}}
export class LanguageDetector extends KindDetector {constructor(){super('commerce-language-v1','language');}}
export class ShopifyDetector extends KindDetector {constructor(){super('commerce-platform-v1','platform');}}
