const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once, EventEmitter } = require('node:events');
const app = require('./server');

test('local UI, offline errors and streaming response', async t => {
  app.locals.client = null;
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const get = (path, opts) => fetch('http://127.0.0.1:' + server.address().port + path, opts);
  const post = (path, body) => get(path, {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
  });
  for (const path of ['/', '/purify.min.js']) assert.equal((await get(path)).status, 200);
  assert.equal((await get('/server.js')).status, 404);
  assert.equal((await (await get('/api/agents')).json()).length, 4);
  assert.equal((await post('/api/chat', {})).status, 400);
  const body = {messages:[{role:'user',content:'hello'}]};
  assert.equal((await post('/api/chat', body)).status, 503);
  app.locals.client = {messages: {
    stream() {
      const stream = new EventEmitter();
      setImmediate(() => {
        stream.emit('text', 'hello');
        stream.emit('finalMessage', {usage:{}});
      });
      return stream;
    },
    async create() { return {content:[{text:'```mermaid\ngraph TD\nA-->B\n```'}]}; }
  }};
  const text = await (await post('/api/chat', body)).text();
  assert.match(text, /"text":"hello"/);
  assert.match(text, /"type":"done"/);
  assert.deepEqual(await (await post('/api/diagram', {description:'sample'})).json(),
                   {diagram:'graph TD\nA-->B'});
});
