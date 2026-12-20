const source=require('fs').readFileSync(__dirname+'/index.html','utf8').split('<script>')[1].split('load()\n</script>')[0]
new Function('document','localStorage',source+`
w=clone(demo);console.log(hint());w=blank();w[2]={r:6,n:3,from:-1};w[4]={r:6,n:2,from:2};w[5]={r:7,n:2,from:-1};for(const q of [525,450]){console.log(hint());if(!hint().startsWith(q+' g'))throw Error();w[4].n--}
`)({querySelector:()=>({})},{})
