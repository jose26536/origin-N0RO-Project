type IdentityStatus = 'MATCHED' | 'ABSENT' | 'MISMATCH' | 'UNVERIFIED' | 'UNAVAILABLE';
export type ReadinessDependencies = {
 account(): Promise<{ id: string } | null>;
 reference(id: string): string;
 identity(id: string): Promise<IdentityStatus>;
 products(id: string): Promise<{ product: string; entitled: boolean; state: string; trialEnd: string | null }[]>;
 stores(id: string): Promise<number>;
};
/** Read-only customer support evidence. Never return credentials, IDs, email or billing objects. */
export async function customerReadiness(deps: ReadinessDependencies) {
 const reply=(body: unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 try {
  const account=await deps.account();if(!account)return reply({ok:false,code:'no_session'},401);
  const identity=await deps.identity(account.id);
  const [products,publishedStoreCount]=await Promise.all([deps.products(account.id),deps.stores(account.id)]);
  const accountControlVerified=identity==='MATCHED'||identity==='ABSENT';
  return reply({ok:true,checkedAt:new Date().toISOString(),accountPersisted:true,accountControlVerified,destinationReference:accountControlVerified?deps.reference(account.id):null,supabaseProductLink:identity,products,publishedStoreCount,shopifyAccess:products.some(p=>p.product==='leads'&&p.entitled)&&publishedStoreCount>0,publicationApprovalRequired:true});
 } catch {return reply({ok:false,code:'readiness_unavailable'},503);}
}
