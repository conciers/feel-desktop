import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGeniusLyrics,findGenius,findLrclib,lyricsProviders} from '../worker/lyrics.js';
const original=globalThis.fetch;
test.afterEach(()=>{globalThis.fetch=original});
test('Genius extracts only lyric containers, preserves breaks, decodes entities and excludes UI',()=>{
 assert.equal(parseGeniusLyrics('<h1>Ignore</h1><div data-lyrics-container="true"><a>One &amp; two</a><br/>Three<span> &#x2665;</span><button>Share</button><span data-exclude-from-selection="true">Ad</span></div><div data-lyrics-container="true">Four</div>'), 'One & two\nThree ♥\n\nFour');
 assert.equal(parseGeniusLyrics('<html>Access denied</html>'),'');
});
test('Genius authenticates metadata requests only and returns explicitly untimed lyrics',async()=>{
 const calls=[];globalThis.fetch=async(url,options)=>{calls.push([String(url),options]);return calls.length===1?Response.json({response:{hits:[{result:{title:'Hello',primary_artist:{name:'Adele'},url:'https://genius.com/Adele-hello-lyrics'}}]}}):new Response('<div data-lyrics-container="true">Fixture line<br>Second line</div>')};
 const result=await findGenius({title:'Hello',artist:'Adele'},{GENIUS_ACCESS_TOKEN:'test-secret'});
 assert.equal(result.candidate.syncLevel,'plain');assert.equal(result.candidate.lyrics.content,'Fixture line\nSecond line');assert.equal(calls[0][1].headers.Authorization,'Bearer test-secret');assert.equal(calls[1][1].headers.Authorization,undefined);assert.ok(!JSON.stringify(result).includes('test-secret'));
});
test('Genius rejects wrong songs and non-Genius URLs',async()=>{
 let count=0;globalThis.fetch=async()=>{count++;return Response.json({response:{hits:[{result:{title:'Hello',primary_artist:{name:'Adele'},url:'https://evil.test/lyrics'}}]}})};
 assert.equal(await findGenius({title:'Hello',artist:'Adele'},{GENIUS_ACCESS_TOKEN:'test'}),null);assert.equal(count,1);
 assert.equal(await findGenius({title:'Other',artist:'Adele'},{GENIUS_ACCESS_TOKEN:'test'}),null);assert.equal(count,2);
});
test('LRCLIB prefers recording-matched timing, rejects other artists, downgrades mismatched duration',async()=>{
 globalThis.fetch=async()=>Response.json([{trackName:'Hello',artistName:'Other',duration:200,syncedLyrics:'[00:01]Wrong'},{trackName:'Hello',artistName:'Adele',duration:400,syncedLyrics:'[00:01]Wrong timing',plainLyrics:'Untimed'},{trackName:'Hello',artistName:'Adele',duration:200,syncedLyrics:'[00:02]Right'}]);
 const found=await findLrclib({title:'Hello (Official Audio)',artist:'Adele',durationMs:200000});assert.equal(found.candidate.syncLevel,'line_level');assert.equal(found.candidate.lyrics.content,'[00:02]Right');
 const plain=await findLrclib({title:'Hello',artist:'Adele',durationMs:600000});assert.equal(plain.candidate.syncLevel,'plain');
});
test('a failing Genius request does not discard LRCLIB results',async()=>{
 globalThis.fetch=async(url)=>{if(String(url).includes('genius.com'))throw Error('provider down');return Response.json([{trackName:'Fixture',artistName:'Artist',duration:200,syncedLyrics:'[00:01]Fixture line'}])};
 const result=await lyricsProviders({title:'Fixture',artist:'Artist',durationMs:200000},{GENIUS_ACCESS_TOKEN:'test'});assert.equal(result[0].provider,'LRCLIB');
});

test('redirect responses are not followed with provider credentials',async()=>{globalThis.fetch=async(url,options)=>{assert.equal(options.redirect,'manual');return new Response(null,{status:302,headers:{location:'https://other.test'}})};await assert.rejects(findGenius({title:'Hello',artist:'Adele'},{GENIUS_ACCESS_TOKEN:'test'}));});
