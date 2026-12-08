'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {feeds}=require('../scripts/public-feed-sources');
test('Opportunity Desk RSS provides an alternate discovery path for its blocked HTML listing',()=>{
 const feed=feeds.find(x=>x.name==='Opportunity Desk');
 assert.equal(feed?.url,'https://opportunitydesk.org/feed/');
 assert.equal(new URL(feed.url).hostname,'opportunitydesk.org');
});
test('Pulitzer Center official grants directory is configured as an HTML lead source',()=>{
 const source=feeds.find(x=>x.name==='Pulitzer Center');
 assert.equal(source?.url,'https://pulitzercenter.org/opportunities/grants-fellowships');
 assert.equal(source?.mode,'official-html-directory');
 assert.equal(new URL(source.url).hostname,'pulitzercenter.org');
});
test('GIJN Saved Links uses its official first-party RSS feed',()=>{
 const feed=feeds.find(x=>x.name==='GIJN Saved Links');
 assert.equal(feed?.url,'https://gijn.org/rounduplink/feed/');
 assert.equal(new URL(feed.url).hostname,'gijn.org');
});
test('public discovery feeds have unique names and URLs',()=>{
 assert.equal(new Set(feeds.map(x=>x.name)).size,feeds.length);
 assert.equal(new Set(feeds.map(x=>x.url)).size,feeds.length);
});
