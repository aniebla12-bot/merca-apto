/* Consulta y clasificación de productos de Open Food Facts (https://world.openfoodfacts.org).
   Se usa cuando un código de barras no está en el catálogo de Mercadona.
   Las reglas imitan las de scripts/classify.py, pero se basan en el nombre, los ingredientes y las
   categorías de Open Food Facts (que rellenan voluntarios), así que son menos fiables.
   Datos de Open Food Facts bajo licencia ODbL. */
(function(){
  const API="https://world.openfoodfacts.org/api/v2/product/";
  const FIELDS="code,product_name,product_name_es,generic_name_es,brands,quantity,categories_tags,labels_tags,ingredients_text_es,ingredients_text,nutriments,image_front_small_url";

  // Motivos propios de esta fuente (el resto se toma de catalogo.reasons)
  const EXTRA={
    pateoff:[2,"Paté: si es refrigerado, la AESAN pide evitarlo (listeria). Si es en lata de conserva, el riesgo es menor: consúmelo nada más abrirlo. Revisa en la etiqueta cómo se conserva."],
    sindatos:[3,"Open Food Facts tiene muy pocos datos de este producto (sin ingredientes ni categoría). No podemos clasificarlo: revisa la etiqueta."],
  };

  const norm=s=>(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
  const has=(t,...re)=>re.some(r=>r.test(t));
  const cat=(cats,...tags)=>tags.some(t=>cats.includes(t));

  function classify(p){
    const name=p.product_name_es||p.product_name||p.generic_name_es||"";
    const n=norm(name+" "+(p.generic_name_es||""));
    const ing=norm((p.ingredients_text_es||p.ingredients_text||"").replace(/_/g,""));
    const cats=p.categories_tags||[], labels=p.labels_tags||[];
    const c=cats.join(" ");
    const alc=p.nutriments&&typeof p.nutriments.alcohol_100g==="number"?p.nutriments.alcohol_100g:null;
    const r=[];
    const add=k=>r.push(k);

    // Bebidas alcohólicas
    const isAlcDrink=has(c,/en:alcoholic-beverages|en:beers|en:wines|en:spirits|en:ciders|en:liqueurs|en:sparkling-wines/) && !has(c,/en:non-alcoholic|en:alcohol-free/);
    if(has(n,/0[,.]0\s*%?/) && (isAlcDrink||has(n,/cerveza|vino|sin alcohol/))) add("apto");
    else if(has(n,/sin alcohol|alcohol free|alcoholfrei/) || has(c,/en:non-alcoholic|en:alcohol-free|en:low-alcohol/)) { if(has(c,/beer|wine|cider|cerveza/)||has(n,/cerveza|vino|sidra|malta/)) add("sinalc"); }
    else if(isAlcDrink || (alc!==null && alc>=1.2) || has(n,/^(vino|cerveza|ginebra|ron|whisky|vodka|licor|cava|sidra|vermut)\b/)) add("alcohol");

    if(has(c,/en:energy-drinks/) || has(n,/energ[ey]tic|energy drink|monster|red bull|burn\b/)) add("energia");
    if(has(c,/en:dietary-supplements|en:food-supplements|en:herbal-supplements/)) add("fito");

    // Pescado
    if(has(n+" "+ing,/pez espada|emperador|atun rojo|thunnus thynnus|tiburon|\bcazon|marrajo|tintorera|\blucio\b|mielga|pintarroja|swordfish/) && !has(n,/pasta tiburon/)) add("mercurio");
    if(has(n,/sushi|poke|sashimi|ceviche|carpaccio|tartar/)) add(has(c,/en:meats/)||has(n,/vacuno|ternera|buey/)?"carnecruda":"crudopesc");
    if(has(c,/en:smoked-fishes|en:smoked-salmons/) || (has(n,/ahumad|marinad/) && has(n,/salmon|sardina|bacalao|trucha|arenque|pescado/))) add("ahumado");
    if(has(n,/boqueron(es)? (en |al )?vinagre|boquerones alinados|anchoa|mojama|huevas/) && !has(n,/pate|aceituna/)) add("crudopesc");
    if(has(n,/\bostra/)) add("ostra");

    // Embutido
    const cooked=has(n,/cocid|\basad|\bpizza|sabor|de pavo|york/) || has(c,/en:cooked-hams|en:white-hams|en:pizzas|en:meals|en:cooked-pork-charcuterie/);
    if(has(n,/fresco|para cocinar|oreado|criollo|parrilla/) && has(n,/chorizo|longaniza|salchicha|butifarra/)) add("fresco");
    else if(!cooked && (has(c,/en:cured-sausages|en:chorizos|en:salamis|en:dry-sausages|en:fuet|en:dry-hams|en:serrano-hams|en:iberian-hams|en:cured-hams|en:sobrasada|en:cecina|en:lomo/) ||
        has(n,/fuet|salchichon|salami|cecina|lomo embuchado|jamon (serrano|iberico|curado|de bellota|de cebo|reserva|gran reserva|de teruel|de trevelez)|paleta (iberica|serrana|de cebo|curada)|sobrasada|\bchorizo|pepperoni|espetec|secallona|longaniza (de pascua|curada|seca)/))) add("curado");
    else if(cooked && has(c,/en:hams|en:sausages|en:mortadella|en:bacon|en:frankfurters|en:cooked-pork-charcuterie|en:poultry-hams|en:turkey/)) add("loncheado");
    if(has(c,/en:fresh-sausages/)) add("fresco");

    // Paté
    if(has(c,/en:pate|en:foies-gras|en:liver-pates/) || has(n,/\bpate\b|foie|mousse de pato/)){
      add(has(c,/en:canned/)||has(n,/\blata\b|conserva/)?"patelata":"pateoff");
    }

    // Lácteos y quesos
    const isCheese=has(c,/en:cheeses/) || has(n,/^queso|\bqueso\b|mozzarella|burrata/);
    const raw=has(ing+" "+n,/leche cruda|lait cru|raw milk/) || has(c,/en:unpasteurised|en:raw-milk/) || has(labels.join(" "),/raw-milk|lait-cru|unpasteurised/);
    if(raw){
      if(has(n,/curado|viejo|anejo|reserva|madurado/) || has(c,/en:hard-cheeses|en:aged-cheeses|en:manchego/)) add("quesocrudo");
      else add("lechecruda");
    }
    if(isCheese){
      if(has(n,/lonchas|loncheado|rallado|sliced|grated/)) add("loncheado");
      if(has(n,/brie|camembert|roquefort|gorgonzola|\bazul|cabrales|valdeon|\brulo|torta del casar|stilton/) || has(c,/en:blue-cheeses|en:soft-cheeses-with-bloomy-rind|en:camemberts|en:bries/)) add("blando");
      else if(has(n,/burgos|requeson|cottage|ricotta|mascarpone|queso fresco|mozzarella|burrata/) || has(c,/en:fresh-cheeses|en:mozzarella/)) add("quesofresco");
    }

    // Carne, pescado y huevos crudos
    if(has(c,/en:fresh-meats|en:raw-meats|en:minced-meats|en:fresh-poultry|en:poultry-meats|en:beef|en:pork-meat|en:raw-chicken/) && !has(c,/en:prepared-meats|en:meals|en:canned/) && !r.length) add("carne");
    if(has(n,/higado/) && has(c,/en:meats|en:offals/) && !has(c,/en:pate/)) add("higado");
    if(has(c,/en:fishes|en:seafood|en:crustaceans|en:molluscs/) && !has(c,/en:canned|en:meals|en:pates|en:smoked/) && !r.some(k=>["crudopesc","ahumado","mercurio"].includes(k))){
      add(has(n,/cocid|cooked|surimi|salpicon/)?"marcocido":"pescado");
    }
    if(has(c,/en:eggs|en:chicken-eggs/) && !has(n,/cocid|liquid|pasteuriz|hilado|chocolate/)) add("huevo");

    // Platos preparados, ensaladas, congelados
    if(has(c,/en:sandwiches|en:salads/) && !has(c,/en:fresh-vegetables/)) add("listo");
    else if(has(c,/en:meals|en:pizzas|en:prepared-meals|en:frozen-ready-made-meals/)) add("calentar");
    if(has(c,/en:bagged-salads|en:leaf-vegetables/) || (has(n,/ensalada|brotes tiernos|canonigos|rucula|lechuga/) && has(c,/en:fresh-vegetables|en:salads/))) add("ensalada");
    if(has(c,/en:frozen-vegetables|en:frozen-fruits/)) add("congveg");
    if(has(n,/germinad|brotes de soja|alfalfa/)) add("brotes");

    // Cafeína y otros
    const decaf=has(n,/descafeinad|descaf|(sin|zero|0%?) cafeina|decaf|caffeine.free/);
    if(!decaf && (has(c,/en:coffees|en:teas|en:colas|en:iced-teas|en:matcha/) || has(n,/\bcafe\b|espresso|capsulas? de cafe|coca.?cola|pepsi|refresco (de )?cola|\bte (verde|negro|rojo|chai|matcha)|matcha/))) add("cafeina");
    if(has(c,/en:herbal-teas|en:infusions/) || has(n,/infusion|poleo.?menta|\btila\b/) || (has(n,/manzanilla/) && has(c,/en:teas|en:herbal/))) add("infusion");
    if(has(n,/regaliz/) || has(ing,/\bregaliz/)) add("regaliz");
    if(has(c,/en:tonic-water/) || has(n,/\btonica\b/)) add("quinina");
    if(has(n,/\balga|\bnori\b|wakame|kombu/)) add("algas");

    // Alcohol en ingredientes (no en horneados ni platos cocinados)
    if(!r.includes("alcohol") && !has(c,/en:breads|en:biscuits|en:cakes|en:pastries|en:meals|en:pizzas|en:sauces|en:canned/) &&
       has(ing,/\blicor|\bron\b|brandy|whisky|conac|\bcava\b|\bvino (dulce|tinto|blanco|de oporto|moscatel|de jerez|oloroso|pedro ximenez)|amaretto|aguardiente|\banis (seco|dulce)|\bjerez\b|\boporto\b/)) add("alcing");

    if(!r.length){
      if(has(c,/en:fresh-fruits|en:fresh-vegetables|en:fruits|en:vegetables/) && !has(c,/en:canned|en:juices|en:frozen/)) add("fruta");
      else if(has(c,/en:canned-tunas|en:tunas/) || (has(n,/\batun\b|bonito/) && has(c,/en:canned/))) add("atun");
      else if(!ing && cats.length<2) add("sindatos");
      else add("apto");
    }
    return {name, r:[...new Set(r)]};
  }

  async function lookup(code, reasons){
    const res=await fetch(API+encodeURIComponent(code)+".json?fields="+FIELDS);
    if(res.status===404) return null;
    if(!res.ok) throw new Error("HTTP "+res.status);
    const d=await res.json();
    if(!d || d.status!==1 || !d.product) return null;
    const p=d.product, {name,r}=classify(p);
    const R=Object.assign({},reasons,EXTRA);
    const lvl=Math.max(...r.map(k=>R[k][0]));
    let rs=r;
    if(lvl===3) rs=["sindatos"];
    else if(lvl>0) rs=r.filter(k=>R[k][0]>0&&R[k][0]<3);
    rs.sort((a,b)=>R[b][0]-R[a][0]);
    // Contexto para «Ingredientes a vigilar» (ingredients.js), equivalente al de classify.py
    const c=(p.categories_tags||[]).join(" ");
    let x="";
    if(/en:breads|en:biscuits|en:cakes|en:pastries|en:viennoiseries|en:crackers|en:cookies|en:wafers/.test(c)) x+="b";
    if(r.some(k=>["calentar","congveg","carne","pescado","fresco","huevo"].includes(k)) || /en:pastas|en:rices|en:soups|en:pizzas|en:meals|en:frozen-ready/.test(c)) x+="h";
    if(/en:canned|en:uht|en:sterilized|en:condiments|en:sauces|en:dried|en:snacks|en:confectioneries|en:chocolates/.test(c)) x+="s";
    if(r.some(k=>["listo","ensalada","loncheado"].includes(k)) || /en:refrigerated|en:chilled|en:fresh-/.test(c)) x+="r";
    const g=(p.ingredients_text_es||p.ingredients_text||"").replace(/_/g,"").replace(/\s+/g," ").trim();
    return {
      g:g||undefined, x,
      src:"off", i:code, e:code,
      n:name||"(producto sin nombre)", brand:p.brands||"",
      c:[(p.categories_tags||[]).length?"Open Food Facts":"", "Open Food Facts", ""],
      f:p.quantity||"", t:p.image_front_small_url||"",
      l:lvl, r:rs, url:"https://world.openfoodfacts.org/product/"+encodeURIComponent(code),
    };
  }

  window.OFF={lookup, EXTRA, classify};
})();
