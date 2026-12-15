import { z } from 'zod';

export const inventoryGrants = ['inventory.read','inventory.manage','inventory.purchase','inventory.receive','inventory.consume','inventory.adjust','inventory.payable'] as const;
export const inventoryKinds = {
  purchase:'Entrada por compra',return:'Devolução de consumo',consume:'Consumo',loss:'Perda',discard:'Descarte',
  'supplier-return':'Devolução ao fornecedor','count-adjust':'Ajuste de inventário',reverse:'Compensação',
} as const;
const id=z.uuid(), date=z.iso.date(), integer=z.number().int(), quantity=integer.min(0).max(1e12);
const positive=quantity.min(1), reason=z.string().trim().min(2).max(500), text=z.string().trim();
const movement=z.enum(['purchase','return','consume','loss','discard','supplier-return','count-adjust','reverse']);
const page=integer.min(0).max(10000).optional(), search=text.max(120).optional();
const period={from:date.optional(),to:date.optional(),page};
const query=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('options')}),
  z.strictObject({op:z.enum(['lots','templates','recover']),id,page}),
  z.strictObject({op:z.enum(['materials','orders']),id:id.optional(),search,status:text.max(30).optional(),page}),
  z.strictObject({op:z.literal('counts'),id:id.optional(),page}),
  z.strictObject({op:z.literal('summary'),...period}),
  z.strictObject({op:z.literal('movements'),...period,material:id.optional(),lot:id.optional(),kind:movement.optional(),search}),
]);
const command=z.discriminatedUnion('op',[
  z.strictObject({op:z.literal('material'),id:id.optional(),code:text.max(40).optional(),barcode:text.max(32).optional(),
    name:text.min(2).max(120),description:text.max(500).optional(),category:text.min(2).max(100),manufacturer:text.min(2).max(100),
    purchaseUnit:text.min(1).max(30).optional(),consumptionUnit:text.min(1).max(30).optional(),conversion:positive.max(1e9).optional(),
    supplier:id.optional(),minimum:quantity,maximum:quantity,location:text.min(1).max(120),tracksLot:z.boolean().optional(),tracksExpiry:z.boolean().optional(),
    referencePrice:quantity.nullable().optional(),reason}),
  z.strictObject({op:z.literal('quick-purchase'),id,supplier:id,categoryId:id,quantity:positive.max(1e9),
    price:positive,date,due:date,lotCode:text.max(80).optional(),expiry:date.optional(),reason}),
  z.strictObject({op:z.literal('material-active'),id,active:z.boolean(),reason}),
  z.strictObject({op:z.literal('block'),id,blocked:z.boolean(),reason}),
  z.strictObject({op:z.literal('order'),supplier:id,expected:date,freight:quantity,reason,items:z.array(z.strictObject({
    material:id,quantity:positive.max(1e9),price:quantity,discount:quantity,
  })).min(1).max(30)}),
  z.strictObject({op:z.enum(['cancel','reverse','return']),id,date:date.optional(),reason}),
  z.strictObject({op:z.literal('receive'),id,quantity:positive,date,lotCode:text.max(80).optional(),expiry:date.optional(),reason}),
  z.strictObject({op:z.literal('payable'),id,categoryId:id,due:date,parts:integer.min(1).max(48),reason}),
  z.strictObject({op:z.literal('move'),id,kind:z.enum(['purchase','consume','loss','discard','supplier-return']),quantity:positive,date,
    amount:quantity.optional(),lotCode:text.max(80).optional(),expiry:date.optional(),appointment:id.optional(),procedure:id.optional(),
    center:id.optional(),confirm:z.boolean().optional(),reason}),
  z.strictObject({op:z.literal('count'),id,quantity,reason}),
  z.strictObject({op:z.literal('approve'),id,date,center:id.optional(),reason}),
  z.strictObject({op:z.literal('template'),id,procedure:id,quantity:positive,active:z.boolean(),reason}),
]);
export const inventoryRequest=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('read'),query}),
  z.strictObject({action:z.literal('write'),key:id,command}),
]);
export type InventoryCommand=z.infer<typeof command>;
export type InventoryQuery=z.infer<typeof query>;
export function inventoryGrant(command:InventoryCommand): typeof inventoryGrants[number] {
  switch(command.op){
    case 'material':case 'material-active':case 'template':return 'inventory.manage';
    case 'order':case 'cancel':return 'inventory.purchase';
    case 'receive':return 'inventory.receive';
    case 'return':return 'inventory.consume';
    case 'payable':case 'quick-purchase':return 'inventory.payable';
    case 'move':return command.kind==='purchase'?'inventory.receive':command.kind==='consume'?'inventory.consume':'inventory.adjust';
    default:return 'inventory.adjust';
  }
}

const nameId=z.object({id,name:z.string()});
const answer=z.object({id});
const material=z.object({
  id,code:z.string(),barcode:z.string().nullable(),name:z.string(),description:z.string(),category:z.string(),manufacturer:z.string(),
  purchase_unit:z.string(),consumption_unit:z.string(),conversion:integer,minimum:integer,maximum:integer,location:z.string(),
  tracks_lot:z.boolean(),tracks_expiry:z.boolean(),active:z.boolean(),balance:integer,inventory_value:integer.nullable(),
  supplier_id:id.nullable(),supplier:z.string().nullable(),expiring:integer,blocked:integer,
  reference_price:integer.nullish(),last_purchase_on:date.nullish(),last_purchase_value:integer.nullish(),
  last_purchase_quantity:integer.nullish(),
});
const receipt=z.object({id,quantity:integer,created_at:z.string(),value:integer.nullable(),payable:id.nullable(),reversed:z.boolean()});
const line=z.object({
  id,material:z.string(),purchase_unit:z.string(),consumption_unit:z.string(),tracks_lot:z.boolean(),tracks_expiry:z.boolean(),purchase_quantity:integer,
  quantity:integer,received:integer,unit_price:integer.nullable(),discount:integer.nullable(),freight:integer.nullable(),total:integer.nullable(),receipts:z.array(receipt),
});
export const inventoryResults={
  options:z.object({suppliers:z.array(nameId),categories:z.array(nameId),centers:z.array(nameId),procedures:z.array(nameId),
    integrated:z.boolean().optional(),
    appointments:z.array(z.object({id,starts_at:z.string(),protocol:z.string()}))}),
  materials:z.array(material),
  lots:z.array(z.object({id,material_id:id,code:z.string(),expires:date.nullable(),blocked:z.boolean(),balance:integer})),
  movements:z.array(z.object({id,revision:integer,material_id:id,material:z.string(),consumption_unit:z.string(),lot:z.string(),
    kind:movement,quantity:integer,effective_on:date,value:integer.nullable(),reverses:id.nullable(),reversed:z.boolean(),reason:z.string().nullable(),
    appointment:id.nullable(),operator:z.string().nullish()})),
  summary:z.object({materials:integer,low:integer,expiry:integer,blocked:integer,value:integer.nullable(),
    period:z.array(z.object({id,material:z.string(),consumption_unit:z.string(),consumed:integer,lost:integer,discarded:integer}))}),
  counts:z.array(z.object({id,expected:integer,actual:integer,created_at:z.string(),actor:id,reason:z.string(),approved_at:z.string().nullable(),
    approval_reason:z.string().nullable(),lot:z.string(),material:z.string(),consumption_unit:z.string()})),
  orders:z.array(z.object({id,supplier:z.string(),expected_on:date,created_at:z.string(),freight:integer.nullable(),total:integer.nullable(),
    status:z.enum(['ordered','partial','received','cancelled']),cancel_reason:z.string().nullable(),cancelled_at:z.string().nullable(),items:z.array(line)})),
  templates:z.array(z.object({id:integer,material_id:id,material:z.string(),consumption_unit:z.string(),quantity:integer,active:z.boolean()})),
  recover:answer.nullable(),write:answer,
};
export type InventoryResult<K extends keyof typeof inventoryResults>=z.infer<typeof inventoryResults[K]>;

export function readStockQuantity(value:string) {
  const parsed=/^(\d{1,10})(?:[.,](\d{1,3}))?$/.exec(value.trim());
  if (!parsed) return NaN;
  return Number(parsed[1])*1000+Number((parsed[2]??'').padEnd(3,'0'));
}
export const formatStockQuantity=(value:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(value/1000);
