for(let i=0;i<500&&!/DONE/.test(document.body.innerText);i++) await new Promise(r=>setTimeout(r,1000));
return document.body.innerText+JSON.stringify(errs);
// SHOT parity
