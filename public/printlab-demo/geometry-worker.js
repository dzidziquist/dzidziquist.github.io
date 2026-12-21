// Keep shell checks and boolean cuts off the editor’s main thread.
importScripts('preview.js', 'recipe.js');
self.onmessage = async ({data}) => {
  try {
    const {action,vertices,lattice,options} = data;
    if(action==='parse-stl'){
      const result=stlVertices(options.buffer);self.postMessage({vertices:result},[result.buffer]);
    } else if(action==='transform-stl'){
      const edit=options.edit,raw=edit.flatten?flattenStlAboveBase(vertices,edit.flatten):vertices;
      const result=options.edited?transformStl(raw,edit.turn,edit.size,edit.mirror):restOnBed(raw);self.postMessage({vertices:result},[result.buffer]);
    } else if (action === 'profile') {
      importedShellProfile(vertices);
      self.postMessage({});
    } else if (action === 'cut') {
      const result = await perforateImportedShell(vertices,lattice);
      self.postMessage({vertices:result}, [result.buffer]);
    } else if(action==='paint-topology'){
      const result=paintTopology(vertices);
      self.postMessage({result},[result.normals.buffer,result.neighbors.buffer]);
    } else if(action==='display'){
      const result=displayMesh(vertices),normal=smoothNormals(result);self.postMessage({result:{vertices:result,normal}},[result.buffer,normal.buffer]);
    } else if(action==='recipe'){
      setRecipeModel(options.model);setRecipeMeshes(options.meshes);
      const result=await buildRecipe(options.recipe,options.values,lattice,options.styles);
      self.postMessage({result},result.map(part=>part.vertices.buffer));
    } else if(action==='validate-solid'){
      self.postMessage({result:await validateSolidMesh(vertices)});
    } else if(action==='assembly-check'){
      self.postMessage({result:await checkAssembly(options.components,options.fitChecks)});
    } else if(action==='assembly-fit'){
      const result=await assemblyOverlap(vertices,options.other,options.poseA,options.poseB);
      self.postMessage({result});
    } else if(action==='features'){
      const result=await applyGeometryFeatures(vertices,options.features);
      const render=displayMesh(result.vertices),normal=smoothNormals(render);
      self.postMessage({result:{...result,render,normal}},[...new Set([result.vertices.buffer,render.buffer,normal.buffer])]);
    } else if(action==='reshape'){
      const result=reshapeSilhouette(vertices,options.points,options.fixed);
      self.postMessage({vertices:result},[result.buffer]);
    } else if(action==='revise'){
      setRecipeModel(vertices);const result=await buildRecipe(options.recipe);
      self.postMessage({result},result.map(part=>part.vertices.buffer));
    } else if (action === 'style') {
      const result=styleImportedMesh(vertices,options.style,options.fixed);
      self.postMessage({vertices:result},[result.buffer]);
    } else if (action === 'import-edit') {
      const {edit,style,points,limit=55}=options;
      const identity=[1,0,0,0,1,0,0,0,1];
      const raw=edit.flatten?flattenStlAboveBase(vertices,edit.flatten):vertices;
      let original=transformStl(raw,edit.turn,edit.size,edit.mirror);
      const initial=original,initialGeometry=inspectGeometry(initial,limit),size=initialGeometry.dimensions;
      if(lattice?.around){
        const t=edit.turn;
        const upright=transformStl(raw,identity,turnSize([t[0],t[3],t[6],t[1],t[4],t[7],t[2],t[5],t[8]],edit.size),false);
        original=transformStl(await perforateImportedShell(upright,lattice),edit.turn,[1,1,1],edit.mirror);
      }
      original=styleImportedMesh(original,style,edit.flatten?.fixed||0);
      const result=reshapeSilhouette(original,points,edit.flatten?.fixed||0);
      const render=displayMesh(result),normal=smoothNormals(render);
      const geometry=result===initial?initialGeometry:inspectGeometry(result,limit),overhang=overhangFlags(result,limit);
      if(geometry.overhangArea<2&&overhang.flagged){for(let i=0;i<overhang.flags.length;i++)if(overhang.flags[i]===2)overhang.flags[i]=1;overhang.close+=overhang.flagged;overhang.flagged=0;}
      self.postMessage({result:{vertices:result,original,size,render,normal,metrics:{limit,geometry,overhang}}},[...new Set([result.buffer,original.buffer,render.buffer,normal.buffer,overhang.flags.buffer])]);
    } else if (action === 'orient') {
      const {edit,limit} = options;
      const raw = edit.flatten ? flattenStlAboveBase(vertices,edit.flatten) : vertices;
      const identity = [1,0,0,0,1,0,0,0,1];
      const xx = multiply(TURNS.x,TURNS.x);
      const downs = [identity,TURNS.x,xx,multiply(TURNS.x,xx),TURNS.y,multiply(TURNS.y,multiply(TURNS.y,TURNS.y))];
      let best = null;
      for (const down of downs) {
        const turn = multiply(down,edit.turn), size = turnSize(down,edit.size);
        const g = inspectGeometry(transformStl(raw,turn,size,edit.mirror),limit);
        const score = g.overhangArea - 2*g.bedArea;
        if (!best || score < best.score-.5) best = {turn,size,score,overhang:g.overhangArea};
      }
      self.postMessage({result:best});
    } else throw new Error('Unknown geometry operation.');
  } catch (error) {
    self.postMessage({error:error.message || String(error)});
  }
};
