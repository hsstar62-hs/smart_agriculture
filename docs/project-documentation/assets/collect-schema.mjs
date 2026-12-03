import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..')
const dir=path.join(root,'supabase/migrations')
const tables=new Map()
function splitTop(value){
 const result=[];let depth=0,quote=false,start=0
 for(let i=0;i<value.length;i++){
  const c=value[i]
  if(c==="'"){if(quote&&value[i+1]==="'"){i++;continue}quote=!quote}
  if(!quote){if(c==='(')depth++;if(c===')')depth--;if(c===','&&depth===0){result.push(value.slice(start,i).trim());start=i+1}}
 }
 result.push(value.slice(start).trim());return result.filter(Boolean)
}
function closing(text,start){
 let depth=1,quote=false
 for(let i=start;i<text.length;i++){
  const c=text[i]
  if(c==="'"){if(quote&&text[i+1]==="'"){i++;continue}quote=!quote}
  if(!quote){if(c==='(')depth++;if(c===')'&&--depth===0)return i}
 }
 throw new Error('Unbalanced SQL CREATE TABLE')
}
const migrations=fs.readdirSync(dir).filter(x=>x.endsWith('.sql')).sort()
for(const filename of migrations){
 const sql=fs.readFileSync(path.join(dir,filename),'utf8')
 for(const m of sql.matchAll(/create table (?:if not exists )?(\w+\.\w+)\s*\(/gi)){
  const start=m.index+m[0].length,end=closing(sql,start)
  const table={name:m[1],columns:[],constraints:[],source:filename}
  for(const part of splitTop(sql.slice(start,end))){
   if(/^(constraint|primary|foreign|unique|check)\b/i.test(part)){table.constraints.push(part);continue}
   const c=part.match(/^(\w+)\s+([\s\S]*)$/);if(c)table.columns.push({name:c[1],definition:c[2].replace(/\s+/g,' '),source:filename})
  }
  tables.set(table.name,table)
 }
 for(const m of sql.matchAll(/alter table\s+(\w+\.\w+)([\s\S]*?);/gi)){
  const table=tables.get(m[1]);if(!table)continue
  for(const part of splitTop(m[2])){
   const c=part.match(/^add column (?:if not exists )?(\w+)\s+([\s\S]*)$/i)
   if(c&&!table.columns.some(x=>x.name===c[1]))table.columns.push({name:c[1],definition:c[2].replace(/\s+/g,' '),source:filename})
  }
 }
}
const tick=String.fromCharCode(96)
const lines=['# 数据字段目录（从本地迁移提取）','','【已实现】以下为迁移中的 CREATE TABLE / ADD COLUMN 声明，不是在线数据库内省结果。默认值是首次声明值；后续约束和函数覆盖见第 06 章。生成器只读 SQL，不执行迁移。','']
for(const t of tables.values()){
 lines.push('## '+t.name,'','| 字段 | SQL 定义 | 首次定义迁移 |','| --- | --- | --- |')
 for(const c of t.columns)lines.push('| '+tick+c.name+tick+' | '+tick+c.definition.replaceAll('|','\\|')+tick+' | ['+c.source+'](../../../supabase/migrations/'+c.source+') |')
 lines.push('')
}
console.log(JSON.stringify({tables:[...tables.values()],migrations,markdown:lines.join('\n')+'\n'}))
