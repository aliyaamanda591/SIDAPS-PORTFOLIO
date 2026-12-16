const rooms = {
  ceo: { hue:266, floor:'#40354c', desk:'executive', name:'CEO' },
  manager: { hue:246, floor:'#333854', desk:'planning' },
  music: { hue:173, floor:'#294b4b', desk:'keys' },
  vocal: { hue:305, floor:'#41334b', desk:'booth' },
  film: { hue:222, floor:'#2a4059', desk:'film' },
  shorts: { hue:151, floor:'#2b463f', desk:'shorts' },
  design: { hue:278, floor:'#443450', desk:'design' },
  marketing: { hue:38, floor:'#4a4142', desk:'planning' },
  quality: { hue:183, floor:'#2e444b', desk:'quality' },
  engineering: { hue:204, floor:'#293b4f', desk:'servers' },
  meeting: { hue:233, floor:'#353752', desk:'table' },
  admin: { hue:263, floor:'#3d384e', desk:'archive' },
};

export function officeScene(room, people, active = false) {
  const canvas=document.createElement('canvas');
  canvas.className='room-scene';
  canvas.width=400;
  canvas.height=220;
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if(!ctx)return canvas;
  const theme=rooms[room];
  const ink=`hsl(${theme.hue} 78% 72%)`;
  const dim=`hsl(${theme.hue} 34% 37%)`;
  const glow=`hsla(${theme.hue}, 74%, 65%, .26)`;
  const face='#292d43', front='#1a2234', edge='#101625';
  const base=([x,y,z=0])=>[159+(x-y)*.73,74+(x+y)*.35-z*.78];
  function polygon(points,color,stroke) {
    ctx.beginPath();
    points.forEach((point,i)=>{const [x,y]=base(point);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
    ctx.closePath();
    ctx.fillStyle=color;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  }
  function line(a,b,color,width=1) {
    const [x,y]=base(a),[endX,endY]=base(b);
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(endX,endY);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  function box(x,y,z,w,d,h,top,side=face,forward=front) {
    polygon([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],forward);
    polygon([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],side);
    polygon([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],top);
  }
  function circle(x,y,z,r,color) {
    const [a,b]=base([x,y,z]);ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  function ellipse(x,y,z,w,d,color) {
    const [a,b]=base([x,y,z]);ctx.beginPath();ctx.ellipse(a,b,w,d,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  function monitor(x,y,z,width=28,mode='track') {
    box(x+width*.42,y+4,z,width*.19,12,8,'#59637b');
    box(x,y,z+8,width,4,24,'#5e6a89','#2d3f5b','#101924');
    polygon([[x+2,y+4.4,z+11],[x+width-2,y+4.4,z+11],[x+width-2,y+4.4,z+29],[x+2,y+4.4,z+29]],'#153340');
    if(mode==='film') {
      polygon([[x+2,y+5,z+14],[x+width-2,y+5,z+14],[x+width-2,y+5,z+28],[x+2,y+5,z+28]],dim);
      line([x+4,y+5,z+13],[x+width-3,y+5,z+13],ink);
    } else {
      const offsets=[2,5,3,8,11,6,10,4,7,2];
      offsets.forEach((offset,index)=>line([x+3+(width-6)*index/offsets.length,y+5,z+17],
        [x+3+(width-6)*index/offsets.length,y+5,z+17+offset],ink,1.3));
    }
  }
  function person(x,y,member,ordinal) {
    const highlighted=member?.active;
    const tone=[ '#e8bfa7','#ae806c','#cd997c','#ebc5a7'][ordinal%4];
    const outfit=highlighted?ink:`hsl(${(theme.hue+ordinal*21)%360} 35% 54%)`;
    ellipse(x,y,0,12,4,highlighted?glow:'#03071299');
    line([x-4,y,0],[x-4,y,13],edge,4);
    line([x+5,y,0],[x+5,y,13],edge,4);
    box(x-7,y-5,8,15,10,14,outfit,dim,outfit);
    line([x+8,y,19],[x+12,y+3,11],outfit,4);
    circle(x,y,27,6.8,'#1b1829');
    circle(x+1,y+1,25,5.2,tone);
    const [screenX,screenY]=base([x,y,40]);
    if(member){
      ctx.fillStyle=highlighted?'#43335c':'#131b2b';
      ctx.beginPath();ctx.roundRect(screenX-15,screenY-9,30,12,4);ctx.fill();
      ctx.font='600 8px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#e9eaf5';
      ctx.fillText(member.name.slice(0,6),screenX,screenY-3);
    }
  }
  function plant(x,y) {
    box(x-5,y-5,0,11,11,10,'#a76d60','#69444c','#84535b');
    line([x,y,10],[x,y,32],'#79a293',2);
    circle(x-4,y+1,27,4,'#619681');circle(x+5,y,24,4,'#4e7a68');
  }
  function desk(x,y,w=69,screen='track') {
    for(const [x1,y1] of [[x,y],[x+w-5,y],[x,y+28],[x+w-5,y+28]])box(x1,y1,0,5,5,22,'#56637d');
    box(x-2,y-2,21,w+4,35,4,'#596077','#313a50','#39435a');
    monitor(x+6,y+4,25,screen==='film'?40:30,screen);
    box(x+12,y+21,25,21,8,1,'#a7a4b9');
  }
  function shelf(x,y,servers=false) {
    box(x,y,0,30,22,43,'#59637a','#2e364a','#1f2b40');
    for(let level=0;level<4;level++){
      const z=5+level*9;
      line([x+2,y+22.5,z],[x+28,y+22.5,z],servers?'#627186':'#a89cbc',3);
      if(servers)circle(x+25,y+23,z,1.5,ink);
    }
  }
  function meeting(x,y) {
    for(const [x1,y1] of [[x,y],[x+63,y],[x,y+38],[x+63,y+38]])box(x1,y1,0,6,6,21,'#50627d');
    box(x-2,y-2,20,72,47,5,'#667088','#303b57','#3d4968');
    for(const i of [10,26,46])box(x+i,y+12,25,10,11,1,'#a9b8d3');
  }

  const bg=ctx.createRadialGradient(205,97,14,200,95,211);
  bg.addColorStop(0,glow);bg.addColorStop(1,'#0c1421');
  ctx.fillStyle=bg;ctx.fillRect(0,0,400,220);
  ellipse(120,75,0,161,40,'#06091266');
  box(0,0,-7,225,150,7,theme.floor,'#171d30','#1c2437');
  for(let i=0;i<225;i+=25)line([i,0,.12],[i,150,.12],'#c7d7ef16');
  for(let i=0;i<150;i+=25)line([0,i,.12],[225,i,.12],'#c7d7ef16');
  polygon([[0,0,0],[0,145,0],[0,145,62],[0,0,62]],'#293149','#58617c');
  polygon([[0,0,0],[225,0,0],[225,0,62],[0,0,62]],'#35405c','#697495');
  polygon([[30,1,16],[130,1,16],[130,1,53],[30,1,53]],'#182d46','#8598ba');
  polygon([[36,1.4,22],[123,1.4,22],[123,1.4,47],[36,1.4,47]],'#223d5b');
  for(const x of [52,75,98])line([x,1.7,22],[x,1.7,47],'#58779d');
  for(const [index,x] of [42,59,80,106].entries()){
    line([x,2,23],[x,2,26+index*4],index%2?ink:'#7799b5',2);
    circle(x+4,2,30+index*3,.9,'#e1bb8f');
  }
  line([145,1,52],[207,1,52],ink,2);

  plant(12,115);
  if(theme.desk==='table'||theme.desk==='executive') {
    meeting(73,49);
    monitor(159,5,12,47,'film');
  } else {
    desk(56,31,74,theme.desk==='film'||theme.desk==='shorts'?'film':'track');
    if(theme.desk==='servers'||theme.desk==='archive'||theme.desk==='booth')shelf(178,9,theme.desk==='servers');
    else if(theme.desk==='keys') {
      box(150,35,16,53,23,6,'#485771','#414d65','#2b354a');
      for(let note=0;note<10;note++)box(152+note*4.8,41,22,3.5,15,1,note%3?'#dfd9df':'#2e3246');
    } else {
      desk(149,22,49,theme.desk==='design'||theme.desk==='quality'?'film':'track');
    }
    if(theme.desk==='booth') {
      line([155,44,0],[155,44,34],'#aab4cb',2);
      circle(155,44,35,5,ink);
    }
    if(theme.desk==='shorts')monitor(169,61,18,12,'film');
    if(theme.desk==='film'){
      box(148,70,27,18,13,11,'#6f718d');
      line([151,74,0],[157,76,26],'#68778d',2);
      line([165,84,0],[157,76,26],'#68778d',2);
    }
  }
  const positions=[[72,89],[147,92],[111,122],[196,69]];
  people.slice(0,4).forEach((member,index)=>{
    const [x,y]=positions[index]; person(x,y,member,index);
  });
  if(active)line([0,150,-1],[225,150,-1],ink,2);
  return canvas;
}
