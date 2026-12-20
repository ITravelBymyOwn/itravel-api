// Strict validation of the PayPal reply, independent of payout submission.
const centValue=v=>typeof v==='string'&&/^\d{1,8}\.\d{2}$/.test(v)?Number(v.replace('.','')):null;
const states=new Map([['SUCCESS','paid'],['RETURNED','returned'],['REFUNDED','returned'],['FAILED','failed'],['DENIED','failed'],['BLOCKED','failed'],['PENDING','processing'],['UNCLAIMED','processing'],['ONHOLD','review']]);
export function verifyPayoutReply(payout,details){
 const fail={status:'review',verified:false};
 if(!payout||!details||details.batch_header?.payout_batch_id!==payout.provider_batch_id||details.batch_header?.sender_batch_header?.sender_batch_id!==payout.id||!Array.isArray(details.items)||details.items.length!==1)return fail;
 const item=details.items[0],sent=item?.payout_item;
 if(sent?.sender_item_id!==payout.id||sent.recipient_type!=='EMAIL'||typeof sent.receiver!=='string'||sent.receiver.toLowerCase()!==String(payout.recipient).toLowerCase()||sent.amount?.currency!==payout.currency||centValue(sent.amount?.value)!==payout.amount_cents)return fail;
 const status=states.get(item.transaction_status);
 if(!status)return fail;
 const fee=centValue(item.payout_item_fee?.value);
 if(status==='paid'&&(fee===null||item.payout_item_fee?.currency!==payout.currency||typeof item.transaction_id!=='string'||! /^[a-zA-Z0-9_-]{1,128}$/.test(item.transaction_id)))return fail;
 return {status,verified:true,fee_cents:fee,transaction_id:status==='paid'?item.transaction_id:null};
}
