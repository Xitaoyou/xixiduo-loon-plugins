const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { createHash } = require('node:crypto');

const script = fs.readFileSync(require.resolve('../../scripts/bilibili/auto-skip-experimental.js'), 'utf8');
const sandbox = { TextEncoder, TextDecoder, Uint8Array, $request: { url: '' }, $done() {} };
vm.runInNewContext(script.replace('const url = $request.url;',
    'Object.assign(globalThis, { videoHashPrefix, fetchSponsorSegments, PlayViewUniteReq, PlayViewUniteReply, PGCAnyModel, newRawBody }); const url = $request.url;'), sandbox);

const videoID = 'BV1TE421w75g';
const cid = '1637675634';
const ad = { category: 'sponsor', actionType: 'skip', cid, segment: [39.798, 54.808] };
const list = { schemaVersion: 4, servers: ['one', 'two'].map(name => ({ role: 'primary', url: 'https://' + name + '.example' })) };
function mock(replies) {
    const store = new Map();
    const urls = [];
    sandbox.$persistentStore = { read: key => store.get(key), write: (value, key) => store.set(key, value) };
    sandbox.$httpClient = {
        get({ url }, cb) {
            urls.push(url);
            const data = replies.shift();
            if (data === null) return cb('offline');
            cb(null, { status: 200 }, JSON.stringify(data));
        },
        post(params, cb) {
            const reply = sandbox.PlayViewUniteReply.create({ playArcConf: {}, playArc: {} });
            cb(null, { status: 200, headers: {} }, sandbox.newRawBody(sandbox.PlayViewUniteReply.toBinary(reply)));
        }
    };
    return urls;
}

test('hash prefixes match SHA-256', () => {
    for (let i = 0; i < 256; i++) {
        const id = 'BV' + String(i).padStart(10, '0');
        assert.equal(sandbox.videoHashPrefix(id), createHash('sha256').update(id).digest('hex').slice(0, 4));
    }
});

test('playback gets automatic clip metadata without a danmaku request', async () => {
    const urls = mock([list, [
        { videoID: 'BV13BmTB4Egf', segments: [ad] },
        { videoID, segments: [ad, { ...ad, cid: '2' }, { ...ad, category: 'intro' },
            { ...ad, actionType: 'mute' }, { ...ad, segment: [0, 7] }, { ...ad, segment: [null, 20] }] }
    ]]);
    const req = sandbox.PlayViewUniteReq.create({ bvid: videoID, vod: { cid } });
    const body = sandbox.newRawBody(sandbox.PlayViewUniteReq.toBinary(req));
    const result = await new Promise(resolve => vm.runInNewContext(script, {
        ...sandbox, console, $request: { url: 'https://grpc.biliapi.net/PlayViewUnite', headers: {}, body }, $done: resolve
    }));
    const reply = sandbox.PlayViewUniteReply.fromBinary(result.response.body.slice(5));
    const clips = sandbox.PGCAnyModel.fromBinary(reply.supplement.value).business.clipInfo;
    assert.equal(clips.length, 1);
    assert.equal(clips[0].start, 39);
    assert.equal(clips[0].end, 55);
    await sandbox.fetchSponsorSegments(videoID, cid);
    assert.deepEqual(urls, ['https://nkbe.top/bilisponsorblock/servers.v4.json', 'https://one.example/api/skipSegments/1234']);
});

test('outages are retried, empty results cached by CID, missing CID ignored', async () => {
    const urls = mock([list, null, null, null, [{ videoID, segments: [ad] }], []]);
    const fetch = sandbox.fetchSponsorSegments;
    assert.equal((await fetch(videoID, '')).length, 0);
    assert.equal(urls.length, 0);
    assert.equal((await fetch(videoID, cid)).length, 0);
    assert.equal((await fetch(videoID, cid)).length, 1);
    assert.equal(urls[4], 'https://two.example/api/skipSegments/1234');
    for (let i = 0; i < 2; i++) assert.equal((await fetch(videoID, '2')).length, 0);
    assert.equal(urls.length, 6);
});
