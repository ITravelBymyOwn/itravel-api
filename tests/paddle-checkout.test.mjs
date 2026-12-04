import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  checkoutProvider, confirmPaddleTransaction, paddleConfig, paddleTransaction, verifyPaddleSignature
} from '../api/_lib/paddle-checkout.js';

const env = {
  ITBMO_PADDLE_SANDBOX:'true', PADDLE_ENV:'sandbox', PADDLE_API_KEY:'fixture',
  PADDLE_CLIENT_TOKEN:'test_fixture', PADDLE_PRODUCT_ID:'pro_fixture', PADDLE_WEBHOOK_SECRET:'fixture',
  ITBMO_PADDLE_MARKETS:'US,fr,CR,US,invalid'
};

test('limits Paddle to configured Sandbox markets and keeps Costa Rica on direct PayPal', () => {
  assert.equal(paddleConfig({}), null);
  assert.equal(paddleConfig({ ...env, PADDLE_ENV:'live' }), null);
  assert.equal(paddleConfig({ ...env, PADDLE_CLIENT_TOKEN:'live_fixture' }), null);
  const config = paddleConfig(env);
  assert.deepEqual(config.markets, ['US','FR']);
  assert.equal(checkoutProvider('FR', config), 'paddle');
  assert.equal(checkoutProvider('CR', config), 'paypal');
  assert.equal(checkoutProvider('GB', config), null);
});

test('only the expected completed transaction can authorize a trip', () => {
  const payment = {id:'payment', amount:'9.59', currency:'USD', provider_order_id:'txn_example',
    metadata:{billing_country:'FR'}};
  const request = paddleTransaction(payment,'pro_fixture');
  assert.equal(request.items[0].price.billing_cycle, null);
  assert.equal(request.items[0].price.unit_price.amount, '959');
  assert.equal(request.items[0].price.tax_mode, 'internal');
  const txn = {id:'txn_example', status:'completed', currency_code:'USD',
    custom_data:request.custom_data, details:{totals:{total:'959',tax:'110'}}};
  assert.deepEqual(confirmPaddleTransaction(payment,txn,'FR'), {taxCents:110,netCents:849});
  assert.equal(confirmPaddleTransaction(payment,txn,'CR'), null);
  for (const changes of [{status:'paid'},{id:'txn_other'},{currency_code:'CAD'},
    {custom_data:{itbmo_payment_id:'other'}},{details:{totals:{total:'1090',tax:'130'}}},
    {details:{totals:{total:'959',tax:null}}}]) {
    assert.equal(confirmPaddleTransaction(payment,{...txn,...changes},'FR'), null);
  }
});

test('verifies the original bytes and timestamp of Paddle notifications', () => {
  const raw = Buffer.from('{"event_type":"transaction.completed"}');
  const ts = 1710000000;
  const sig = createHmac('sha256','fixture').update(ts + ':').update(raw).digest('hex');
  const header = `ts=${ts};h1=${sig}`;
  assert.equal(verifyPaddleSignature(raw,header,'fixture',ts*1000), true);
  assert.equal(verifyPaddleSignature(Buffer.concat([raw,Buffer.from(' ')]),header,'fixture',ts*1000), false);
  assert.equal(verifyPaddleSignature(raw,header,'fixture',ts*1000+31000), false);
  assert.equal(verifyPaddleSignature(raw,header,'wrong',ts*1000), false);
});
