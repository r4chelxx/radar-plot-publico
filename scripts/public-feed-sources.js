'use strict';
const feeds=[
 {name:'GIJN',url:'https://gijn.org/feed/',fallback:'https://gijn.org/'},
 {name:'Data Is Plural',url:'https://www.data-is-plural.com/feed.xml'},
 {name:'Nieman Lab',url:'https://www.niemanlab.org/feed/'},
 {name:'The Fix Media',url:'https://thefix.media/feed/',fallback:'https://thefix.media/'},
 // Opportunity Desk blocks the HTML listing for automated fetches; its official
 // WordPress RSS endpoint provides item links for downstream primary-source review.
 {name:'Opportunity Desk',url:'https://opportunitydesk.org/feed/'}
];
module.exports={feeds};
