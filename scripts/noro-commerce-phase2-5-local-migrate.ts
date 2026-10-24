import {readFile} from 'node:fs/promises';
import {PrismaClient} from '@prisma/client';
const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;
if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/noro_phase1dfix')throw Error('Isolated local DB required');
async function main(){const db=new PrismaClient({datasources:{db:{url}}});try{const sql=await readFile('prisma/migrations/20261007002500_noro_commerce_history_assessment/migration.sql','utf8');const statements:string[]=[];let buf='',dollar=false;for(let i=0;i<sql.length;i++){if(sql.slice(i,i+2)==='$$'){dollar=!dollar;buf+='$$';i++;continue;}buf+=sql[i];if(sql[i]===';'&&!dollar){statements.push(buf);buf='';}}await db.$transaction(async tx=>{for(const s of statements)await tx.$executeRawUnsafe(s);},{timeout:10000});console.log('LOCAL_ONLY_ADDITIVE_MIGRATION=PASS');}finally{await db.$disconnect();}}
main().catch(e=>{console.error(String(e));process.exitCode=1;});
