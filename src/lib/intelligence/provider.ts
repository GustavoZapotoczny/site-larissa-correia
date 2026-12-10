import 'server-only';
import { decision,type Decision,type Evidence,type ToolQuery } from './contract';

type FactReference=Readonly<{reference:string;current:string;previous:string|null}>;
type ModelContext=Readonly<{
  focusRequested:string|null;
  facts:ReadonlyArray<FactReference>;
  suggested:ReadonlyArray<Decision['suggestions'][number]>;
}>;
export interface IntelligenceProvider {
  interpret(input:ModelContext,signal:AbortSignal):Promise<unknown>;
}

export const localDemonstration:IntelligenceProvider={
  async interpret(input,signal){
    signal.throwIfAborted();
    return {focus:input.focusRequested?[input.focusRequested]:input.facts.slice(0,8).map((fact)=>fact.reference),
      suggestions:input.suggested};
  },
};

const rules=[
  ['financial','overdue','receivables'],['operations','occupation','occupancy'],
  ['commercial','lateFollowups','followups'],['inventory','critical','stock'],['lab','labOverdue','lab'],
] as const;

export function safeContext(evidence:Evidence,query:ToolQuery):ModelContext{
  const facts=evidence.sections.flatMap(({section,metrics,previous})=>Object.entries(metrics).flatMap(([key,value])=>
    value?.state==='value'?[{reference:section+'.'+key,current:value.value,previous:previous[key as keyof typeof previous]?.value??null}]:[]));
  const requested=query.section+'.'+query.metric;
  const focusRequested=facts.some((fact)=>fact.reference===requested)?requested:null;
  const suggested=rules.flatMap(([section,key,action])=>{
    const fact=facts.find((item)=>item.reference===section+'.'+key);
    if(!fact)return [];
    const value=Number(fact.current);
    return (action==='occupancy'?value<70:value>0)?[action]:[];
  });
  return {focusRequested,facts,suggested};
}

export async function interpret(provider:IntelligenceProvider,input:ModelContext,timeout:number):Promise<{state:'complete'|'degraded';result:Decision}>{
  const refs=new Set(input.facts.map((fact)=>fact.reference));
  const suggestions=new Set(input.suggested);
  const abort=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const limit=new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>{abort.abort();reject(new Error('Provider unavailable'));},timeout);
    });
    const result=decision.parse(await Promise.race([limit,Promise.resolve().then(()=>provider.interpret(input,abort.signal))]));
    if(result.focus.some((key)=>!refs.has(key))||result.suggestions.some((item)=>!suggestions.has(item))
      ||new Set(result.focus).size!==result.focus.length||new Set(result.suggestions).size!==result.suggestions.length)throw new Error('Invalid provider result');
    return {state:'complete',result};
  }catch{
    return {state:'degraded',result:{focus:[],suggestions:[]}};
  }finally{if(timer)clearTimeout(timer);}
}
