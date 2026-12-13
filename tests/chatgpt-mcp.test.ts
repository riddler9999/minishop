import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createChatGptHandler} from '../api/chatgpt.ts';
import {isChatGptToken,type ChatGptConfig} from '../api/_mcp/chatgpt-auth.ts';
import {isAllowedPhotoUrl} from '../api/_mcp/chatgpt-product-photo.ts';
import {McpError} from '../api/_mcp/errors.ts';

const config: ChatGptConfig = {
  resource:'https://preview.example/api/chatgpt',issuer:'https://auth.example/auth/v1',
  storefrontOrigin:'https://preview.example',clientIds:['chatgpt-client'],publicKey:'fixture-anon-key',
};

test('OAuth tokens are bound to the approved client, issuer and resource', () => {
  const token = {iss:config.issuer,aud:'authenticated',resource:config.resource,sub:'seller-a',role:'authenticated',client_id:'chatgpt-client',exp:200};
  assert.equal(isChatGptToken(token,config,100),true);
  for (const patch of [{resource:undefined},{iss:'https://other.example'},{client_id:'other'},{nbf:150},{exp:100},{role:'anon'}]) {
    assert.equal(isChatGptToken({...token,...patch},config,100),false);
  }
});

test('MCP SDK supports discovery, tool listing, the seller widget and OAuth challenge', async (t) => {
  const handler = createChatGptHandler({config:() => config,async authenticate() {
    throw new McpError('AUTH_REQUIRED',401,'Connect account.');
  }});
  const server = createServer((req,res) => {void handler(req,res).catch((error) => res.destroy(error));});
  await new Promise<void>((resolve) => {server.listen(0,'127.0.0.1',resolve);});
  t.after(() => new Promise<void>((resolve,reject) => server.close((err) => err ? reject(err) : resolve())));
  const address = server.address();
  assert(address && typeof address === 'object');
  const origin = 'http://127.0.0.1:' + address.port;
  const metadata = await fetch(origin + '/.well-known/oauth-protected-resource/api/chatgpt').then((res) => res.json());
  assert.deepEqual(metadata.authorization_servers,[config.issuer]);
  assert.equal(metadata.resource,config.resource);
  const client = new Client({name:'minishop-tests',version:'1.0.0'});
  await client.connect(new StreamableHTTPClientTransport(new URL(origin + '/api/chatgpt')));
  try {
    const {tools} = await client.listTools();
    assert.equal(tools.length,18);
    for(const name of ['get_design_context','generate_store_design','edit_store_design','preview_store_design','publish_store_design','rollback_store_design']) assert(tools.some(tool=>tool.name===name));
    assert(!tools.some(tool=>tool.name==='update_store_theme'||tool.name==='add_store_section'));
    const preview=await client.readResource({uri:'ui://minishop/freeform-preview.html'});
    assert.match(String(preview.contents[0]?.text),/tools\/call/);
    assert(tools.some((tool) => tool.name === 'update_order_status' && tool.annotations?.destructiveHint));
    assert(tools.every((tool) => (tool._meta?.securitySchemes as {type:string}[])[0]?.type === 'oauth2'));
    assert(!tools.some((tool) => /purchase|upgrade|checkout|pay_subscription/.test(tool.name)));
    assert.deepEqual(tools.find((tool) => tool.name === 'attach_product_photo')?._meta?.['openai/fileParams'],['photo']);
    const result = await client.callTool({name:'get_my_store',arguments:{}});
    assert.equal(result.isError,true);
    assert.match(String(result._meta?.['mcp/www_authenticate']),/oauth-protected-resource\/api\/chatgpt/);
    const widget = await client.readResource({uri:'ui://minishop/seller-console.html'});
    assert.match(String(widget.contents[0]?.text),/ui\/notifications\/tool-result/);
  } finally {
    await client.close();
  }
});

test('product photos require the exact download host and standard HTTPS', () => {
  const hosts = new Set(['files.oaiusercontent.com']);
  assert.equal(isAllowedPhotoUrl(new URL('https://files.oaiusercontent.com/object?sig=test'),hosts),true);
  for (const url of ['http://files.oaiusercontent.com/object','https://files.oaiusercontent.com.invalid/object',
    'https://files.oaiusercontent.com:8443/object','https://seller@files.oaiusercontent.com/object']) {
    assert.equal(isAllowedPhotoUrl(new URL(url),hosts),false);
  }
});
