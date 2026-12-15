const wait=setInterval(()=>{const g=window.PES6;if(!g?.Storage?.isReady?.())return;clearInterval(wait);g.Runtime.Player.start('off');},150);
