import test from 'node:test';
import assert from 'node:assert/strict';
import {membershipInput,membershipRpc,membershipCounts} from '../api/_lib/astra-membership.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
test('membership accepts only validated IDs and strips client actor or financial fields',()=>{
  assert.deepEqual(membershipInput({campaign_id:a,prospect_id:b,actor:'spoof',commission:100},'astra_membership_add'),{campaign_id:a,prospect_id:b});
  assert.throws(()=>membershipInput({campaign_id:'bad',prospect_id:b},'astra_membership_remove'));
  assert.throws(()=>membershipInput({ids:[a]},'astra_membership_counts'));
});
test('search and pagination validated',()=>{
  assert.deepEqual(membershipInput({search:'  viajes ',offset:50},'astra_membership_choices'),{offset:50,search:'viajes'});
  for(const offset of [-1,1.1,100001,'x'])assert.throws(()=>membershipInput({offset},'astra_membership_choices'));
  assert.throws(()=>membershipInput({search:'a'.repeat(101)},'astra_membership_choices'));
});
test('membership RPC uses authenticated actor and distinct action',async()=>{
  await membershipRpc(a,'add',{prospect_id:b,campaign_id:a},async(path,opt)=>{
    assert.equal(path,'/rpc/itbmo_astra_membership');assert.deepEqual(JSON.parse(opt.body),{p_actor:a,p_action:'add',p_data:{prospect_id:b,campaign_id:a}});return {status:'saved'};
  });
});
test('membership counts never change legacy funnel metrics and unknown result fails',async()=>{
  const rows=[{id:a,prospects:7,contacted:2},{id:b,prospects:1}];
  assert.deepEqual(await membershipCounts(a,rows,async()=>({status:'ok',counts:{[a]:3}})),[{...rows[0],astra_members:3},{...rows[1],astra_members:0}]);
  await assert.rejects(membershipCounts(a,rows,async()=>({status:'forbidden'})));
});
