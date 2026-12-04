/* «Ingredientes a vigilar»: detecta en la lista de ingredientes los que podrían preocupar en el embarazo
   (leche, huevo, alcohol, embutido curado, cafeína, pescado…) y dice si en ESTE producto son un problema o no.
   Lo usan el catálogo de Mercadona y los productos de Open Food Facts.

   ctx: { b: horneado/galleta, h: se cocina o calienta antes de comer, s: conserva o producto estable sin frío,
          r: listo para comer y refrigerado, codes: motivos ya asignados al producto, name: nombre normalizado }
   Devuelve { items:[{t: etiqueta, l: 0 apto | 1 precaución | 2 evitar, m: explicación}], html: ingredientes resaltados } */
(function(){
  // Normaliza carácter a carácter (misma longitud que el original) para poder resaltar sobre el texto real
  const fold=s=>Array.from(s,ch=>{const b=ch.normalize("NFD")[0].toLowerCase(); return b.length===1?b:ch;}).join("");
  const esc=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

  function analyze(text, ctx){
    if(!text) return null;
    ctx=ctx||{}; const codes=new Set(ctx.codes||[]); const name=ctx.name||"";
    let t=fold(text);
    const cooked=!!(ctx.b||ctx.h), stable=!!ctx.s;
    const items=[], spans=[];
    const seen=new Set();

    // Busca un patrón; guarda las posiciones para resaltar y devuelve las palabras encontradas
    function find(re){
      const g=new RegExp(re.source, re.flags.includes("g")?re.flags:re.flags+"g");
      const words=[]; let m;
      while((m=g.exec(t))){ if(!m[0]){g.lastIndex++;continue;} spans.push([m.index,m.index+m[0].length]); words.push(text.substr(m.index,m[0].length).trim().toLowerCase()); }
      return [...new Set(words)];
    }
    // Borra un tramo del texto de trabajo (para que «vinagre de vino» no cuente como vino)
    function blank(re){ t=t.replace(new RegExp(re.source,"g"),m=>" ".repeat(m.length)); }
    function add(key,label,l,m){ if(seen.has(key)) return; seen.add(key); items.push({t:label,l,m}); }
    const list=w=>w.slice(0,3).join(", ");
    const how=ctx.b?"se hornea":ctx.h?"se cocina o calienta":"es una conserva o un producto tratado con calor";

    // «Puede contener trazas de…» no es un ingrediente: se ignora
    blank(/puede contener[^.;]*|contiene trazas[^.;]*|trazas de[^.;]*|elaborado en una (fabrica|planta)[^.;]*/);

    // --- Leche y quesos ---
    let w=find(/\bleche cruda|\blait cru\b|\braw milk\b/);
    if(w.length){
      if(codes.has("quesocrudo")) add("leche","Leche cruda",1,"Es el motivo del aviso de arriba.");
      else if(codes.has("lechecruda")) add("leche","Leche cruda",2,"Es el motivo del aviso de arriba.");
      else if(cooked) add("leche","Leche cruda",0,`Leche cruda, pero el producto ${how}: el calor elimina la listeria. Apto bien cocinado.`);
      else add("leche","Leche cruda",2,"Leche cruda (sin pasteurizar) en un producto que se come tal cual: riesgo de listeria. Evitar.");
    }
    blank(/\bleche de (coco|almendras?|soja|avena|arroz|avellanas?)|\bleches? vegetal(es)?/);
    w=find(/\b(leche|leches|nata|lactosuero|suero (de )?(leche|lacteo)|mantequilla|yogur|requeson|cuajada|lacteos?|proteinas? de (la )?leche|queso|quesos)\b/);
    if(w.length && !seen.has("leche"))
      add("leche","Lácteos ("+list(w)+")",0,"No indica «leche cruda» (sería obligatorio ponerlo), así que la leche está pasteurizada o tratada con calor: apto.");
    w=find(/\b(roquefort|gorgonzola|brie|camembert|queso azul|cabrales|valdeon|torta del casar)\b/);
    if(w.length && !["blando","quesofresco","lechecruda","quesocrudo"].some(c=>codes.has(c)) && !/^queso (roquefort|gorgonzola|brie|camembert|azul)/.test(name)){
      if(cooked||stable) add("blando","Queso blando o azul ("+list(w)+")",0,`Queso blando o azul, pero el producto ${how}: apto.`);
      else add("blando","Queso blando o azul ("+list(w)+")",1,"Queso blando o azul en un producto que se come sin cocinar. Si es pasteurizado la AESAN lo admite; otras guías aconsejan calentarlo.");
    }

    // --- Huevo ---
    w=find(/\b(huevos?|yemas?|claras? de huevo|ovoproductos?|albumina de huevo)\b/);
    if(w.length && !codes.has("huevo")){
      if(cooked) add("huevo","Huevo",0,`El huevo va cocinado porque el producto ${how}: apto.`);
      else add("huevo","Huevo",0,"En los productos industriales el huevo va pasteurizado (es obligatorio en mayonesas y salsas): apto. Lo que hay que evitar es el huevo crudo casero.");
    }

    // --- Alcohol ---
    const vin=find(/\bvinagres?( de (vino|jerez|modena|manzana|sidra|arroz|alcohol))?( balsamico)?( de modena)?/);
    blank(/\bvinagres?( de (vino|jerez|modena|manzana|sidra|arroz|alcohol))?( balsamico)?( de modena)?/);
    blank(/\bsin alcohol\b|\banis (estrellado|verde)\b|\bazucar alcohol/);
    w=find(/\b(vinos?|licor(es)?|ron|brandy|whisky|conac|cava|anis (seco|dulce)|aguardiente|jerez|oporto|cerveza|sidra|alcohol etilico|alcohol|amaretto|moscatel|marsala|vermut|ginebra|vodka|pedro ximenez|oloroso)\b/);
    if(w.length && !codes.has("alcohol") && !codes.has("sinalc")){
      const label="Alcohol ("+list(w)+")";
      if(codes.has("alcing")) add("alc",label,1,"Lleva bebida alcohólica sin cocinar: contiene algo de alcohol. En el embarazo, mejor evitarlo.");
      else if(cooked) add("alc",label,0,`Lleva ${list(w)}, pero el producto ${how} y el alcohol se evapora casi por completo: apto en cantidades normales.`);
      else if(w.every(x=>x.startsWith("alcohol"))) add("alc",label,0,"Alcohol etílico usado como soporte de aromas o conservante: cantidad mínima, apto.");
      else if(stable) add("alc",label,0,`Lleva ${list(w)} en pequeña cantidad en un producto cocinado o en conserva: apto.`);
      else add("alc",label,1,`Lleva ${list(w)}: puede quedar algo de alcohol. Con moderación.`);
    }
    if(vin.length) add("vinagre","Vinagre",0,"El vinagre (también el de vino) no contiene alcohol: apto.");

    // --- Cafeína ---
    w=find(/\b(cafe descafeinado|descafeinado)\b/);
    if(w.length) add("descaf","Café descafeinado",0,"Descafeinado: apenas tiene cafeína. Apto.");
    blank(/\b(cafe descafeinado|descafeinado)\b/);
    w=find(/\b(cafe|cafes|cafe soluble|extracto de cafe|te|te verde|te negro|te rojo|extracto de te( verde| negro)?|matcha|guarana|cafeina|nuez de cola|extracto de nuez de cola)\b/);
    if(w.length){
      const label="Cafeína ("+list(w)+")";
      if(/descaf|(sin|zero|0%?) cafeina/.test(name)) add("cafe",label,0,"Es la versión descafeinada o sin cafeína: apenas tiene. Apto.");
      else if(codes.has("energia")) add("cafe",label,2,"Bebida energética: mucha cafeína y otros estimulantes. No recomendada en el embarazo.");
      else if(codes.has("cafeina")) add("cafe",label,1,"Contiene cafeína: cuenta para el límite de 200 mg al día (unas 2 tazas de café).");
      else if(/\bcafe|capuccino|cappuccino|tiramisu|moka|mocha|\bte\b|matcha|\bcola\b|guarana/.test(name)) add("cafe",label,1,`Lleva ${list(w)}: aporta algo de cafeína, que suma al límite de 200 mg al día.`);
      else add("cafe",label,0,`Lleva ${list(w)} en cantidad muy pequeña (aroma, extracto o antioxidante): apenas aporta cafeína. Apto.`);
    }

    // --- Pescado ---
    w=find(/\b(pez espada|emperador|atun rojo|thunnus thynnus|tiburon|cazon|marrajo|tintorera|lucio|mielga|pintarroja)\b/);
    if(w.length && !/pasta tiburon/.test(name)) add("mercurio","Pescado con mercurio ("+list(w)+")",2,"Pez espada, atún rojo, tiburón o lucio: la AESAN pide evitarlos en el embarazo por el mercurio.");
    w=find(/\b(atun|bonito del norte|bonito)\b/);
    if(w.length && !seen.has("mercurio")) add("atun","Atún",0,"Suele ser atún claro o bonito (no atún rojo) y va cocinado o en conserva: apto. Varía con otros pescados.");
    w=find(/\b(salmon|trucha|bacalao|sardinas?|arenque|caballa)( \w+)? ahumad[oa]s?\b|\bahumad[oa]s? de (salmon|trucha|bacalao)\b/);
    if(w.length && !codes.has("ahumado")){
      if(cooked||stable) add("ahumado","Pescado ahumado",0,`Pescado ahumado, pero el producto ${how}: apto.`);
      else add("ahumado","Pescado ahumado",2,"Pescado ahumado en un producto refrigerado listo para comer: la AESAN lo desaconseja por la listeria. Solo cocinado.");
    }
    w=find(/\b(anchoas?|boquerones?)\b/);
    if(w.length && !codes.has("crudopesc")){
      if(stable||cooked) add("anchoa","Anchoa o boquerón",0,"En conserva o cocinado: apto.");
      else add("anchoa","Anchoa o boquerón",1,"Anchoa o boquerón en un producto refrigerado: si está marinado en crudo, mejor evitarlo.");
    }

    // --- Embutido curado ---
    w=find(/\b(jamon curado|jamon serrano|jamon iberico|paleta iberica|chorizo|salchichon|lomo embuchado|sobrasada|pepperoni|salami|cecina|fuet|longaniza|panceta curada)\b/);
    if(w.length && !codes.has("curado")){
      const label="Embutido curado ("+list(w)+")";
      if(/sabor|aroma/.test(name)) add("curado",label,0,"Solo da sabor (aroma o extracto): apto.");
      else if(codes.has("loncheado") && /salchicha|frankfurt|fiambre|mortadela|chopped|cocid/.test(name)) add("curado",label,0,"Va dentro de un fiambre cocido: el producto ya está tratado con calor. Apto (mejor caliente).");
      else if(ctx.h) add("curado",label,0,"El embutido se cocina con el producto: apto si lo calientas bien, hasta que humee por dentro.");
      else if(ctx.b||stable) add("curado",label,0,`El embutido va cocinado porque el producto ${how}: apto.`);
      else add("curado",label,1,"Embutido curado sin cocinar en un producto listo para comer: riesgo de toxoplasma. Mejor calentarlo o, si tu análisis confirma inmunidad, tomarlo tal cual.");
    }
    w=find(/\b(bacon|panceta)\b/);
    if(w.length && !seen.has("curado") && !/^(bacon|panceta)/.test(name)){
      if(cooked||stable) add("bacon","Bacón o panceta",0,`Va cocinado porque el producto ${how}: apto.`);
      else add("bacon","Bacón o panceta",1,"Bacón o panceta en un producto listo para comer: mejor calentarlo.");
    }

    // --- Otros ---
    if(find(/\bhigado\b/).length && !codes.has("higado")) add("higado","Hígado",1,"El hígado tiene mucha vitamina A, que en exceso no es buena en el embarazo: con moderación.");
    if(find(/\bregaliz\b/).length && !codes.has("regaliz")) add("regaliz","Regaliz",1,"El regaliz en cantidad no se recomienda en el embarazo: con moderación.");
    if(find(/\bquinina\b/).length && !codes.has("quinina")) add("quinina","Quinina",1,"La quinina (tónica) se recomienda con moderación en el embarazo.");
    // Derivados de algas en cantidad mínima: colorante (espirulina), espesante (carragenano, alginato) o calcio de algas
    // La espirulina en golosinas, chocolates o yogures es un colorante azul/verde
    if(!/espirulina|alga/.test(name)){
      if(find(/\bespirulina\b/).length) add("algasmin","Espirulina",0,"Se usa como colorante en cantidad muy pequeña: apto.");
      blank(/\bespirulina\b/);
    }
    const minor=/\b(concentrado|extracto|calcio|carbonato calcico) de (algas?|espirulina)\b|\b(concentrado|extracto) de algas\b|\balgas? (calcareas?|lithothamn\w*|chondrus crispus)\b|\bchondrus crispus\b|\blithothamn\w*\b|\b(espirulina|algas?)\)?,? ?\(?(concentrado|colorante)/;
    w=find(minor);
    if(w.length) add("algasmin","Derivado de algas ("+list(w)+")",0,"Se usa en cantidad muy pequeña (colorante, espesante o calcio): apto.");
    blank(minor);
    w=find(/\b(algas?|wakame|nori|kombu|espirulina|fucus|kelp)\b/);
    if(w.length && !codes.has("algas")) add("algas","Algas ("+list(w)+")",1,"Las algas pueden aportar mucho yodo: con moderación.");
    w=find(/\b(ginseng|ginkgo|hierba de san juan|hiperico|equinacea)\b/);
    if(w.length) add("plantas","Plantas medicinales ("+list(w)+")",1,"No se recomiendan en el embarazo sin consultarlo con tu médico o matrona.");

    if(!items.length) return null;

    // Texto con los ingredientes resaltados
    spans.sort((a,b)=>a[0]-b[0]);
    let html="", pos=0;
    for(const [a,b] of spans){ if(a<pos) continue; html+=esc(text.slice(pos,a))+"<mark>"+esc(text.slice(a,b))+"</mark>"; pos=b; }
    html+=esc(text.slice(pos));
    items.sort((a,b)=>b.l-a.l);
    return {items, html};
  }

  window.INGWATCH={analyze};
})();
