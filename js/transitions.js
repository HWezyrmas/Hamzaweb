/* Section transitions: a mint slash sweeps across each heading rule, then the heading slides in. */
(function(){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  var heads=[].slice.call(document.querySelectorAll('.shead'));
  if(!heads.length) return;
  document.documentElement.classList.add('sx-on');
  heads.forEach(function(h){var t=h.querySelector('h2');if(t)h.setAttribute('data-ghost',t.textContent.trim())});
  var q=false;
  var c=function(v){return v<0?0:v>1?1:v};
  function run(){
    q=false;
    var vh=innerHeight;
    heads.forEach(function(h){
      var r=h.getBoundingClientRect();
      if(r.top>-300&&r.top<vh+300) h.style.setProperty('--py',((vh*.5-r.top)*.3).toFixed(1)+'px');
      if(r.bottom<-40||r.top>vh+40) {
        if(r.top<0){h.style.setProperty('--sx',0);h.style.setProperty('--sh',1)}
        return;
      }
      var t=(vh-r.top)/vh;            /* 0 when the heading enters at the bottom */
      var p=c(t/.24);                 /* slash progress */
      var s=c((t-.06)/.22);           /* heading progress, slightly behind */
      var grow=p<.55;
      h.style.setProperty('--sxo',grow?'left':'right');
      h.style.setProperty('--sx',grow?(p/.55).toFixed(3):(1-(p-.55)/.45).toFixed(3));
      h.style.setProperty('--sh',s.toFixed(3));
    });
  }
  function req(){if(!q){q=true;requestAnimationFrame(run)}}
  addEventListener('scroll',req,{passive:true});
  addEventListener('resize',req);
  run();
})();
