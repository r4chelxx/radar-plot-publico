'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {feeds}=require('../scripts/public-feed-sources');
test('Opportunity Desk RSS provides an alternate discovery path for its blocked HTML listing',()=>{
 const feed=feeds.find(x=>x.name==='Opportunity Desk');
 assert.equal(feed?.url,'https://opportunitydesk.org/feed/');
 assert.equal(new URL(feed.url).hostname,'opportunitydesk.org');
});
test('public discovery feeds have unique names and URLs',()=>{
 assert.equal(new Set(feeds.map(x=>x.name)).size,feeds.length);
 assert.equal(new Set(feeds.map(x=>x.url)).size,feeds.length);
});
