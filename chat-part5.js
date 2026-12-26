
/* =====================================================
   PART 5: MULTIPLE PICTURES/VIDEOS AND COMPRESSION
===================================================== */

const BATCH_MAX_ITEMS = 10;
const BATCH_MAX_VIDEO_MB = 15;
const PICTURE_MAX_SIDE = 1600;
const PICTURE_QUALITY = 0.75;

let selectedBatch = [];
let batchPreviewUrls = [];
let batchSending = false;

const originalClearSelectedMedia = clearSelectedMedia;
const originalSendMessage = sendMessage;


/* Clearing the preview also clears the batch */

clearSelectedMedia = function(){
  selectedBatch = [];
  batchPreviewUrls.forEach(function(url){ URL.revokeObjectURL(url); });
  batchPreviewUrls = [];
  originalClearSelectedMedia();
};


/* Show small previews of everything selected */

function renderBatch(){

  previewContent.innerHTML = "";

  const grid = document.createElement("div");
  grid.style.cssText =
    "display:flex;gap:8px;overflow-x:auto;max-width:100%;align-items:center;";

  selectedBatch.forEach(function(item){

    const url = URL.createObjectURL(item.file);
    batchPreviewUrls.push(url);

    const element = document.createElement(
      item.type === "video" ? "video" : "img"
    );
    element.src = url;
    element.muted = true;
    element.style.cssText =
      "width:70px;height:70px;object-fit:cover;border-radius:10px;flex-shrink:0;";

    grid.appendChild(element);

  });

  const count = document.createElement("div");
  count.className = "previewType";
  count.textContent = selectedBatch.length + " selected";
  count.style.flexShrink = "0";
  grid.appendChild(count);

  previewContent.appendChild(grid);
  mediaPreviewArea.classList.add("show");

  selectedMediaFile = selectedBatch[0].file;
  selectedMediaType = selectedBatch[0].type;

}


/* Add newly picked files to the batch */

function addToBatch(files, type){

  const items = selectedBatch.slice();

  for(const file of files){

    if(items.length >= BATCH_MAX_ITEMS){
      alert("You can send up to " + BATCH_MAX_ITEMS + " at once.");
      break;
    }

    const valid = type === "image"
      ? validateImageFile(file)
      : validateVideoFile(file);

    if(!valid){
      continue;
    }

    if(type === "video" && file.size > BATCH_MAX_VIDEO_MB * 1024 * 1024){
      alert(file.name + " is larger than " + BATCH_MAX_VIDEO_MB + " MB.");
      continue;
    }

    items.push({ file: file, type: type });

  }

  if(items.length === 0){
    return;
  }

  clearSelectedMedia();
  selectedBatch = items;
  renderBatch();

}


/* Run before the old single-file handlers, and replace them */

[[imageInput, "image"], [videoInput, "video"]].forEach(function(pair){

  const input = pair[0];
  const type = pair[1];

  input.addEventListener("change", function(event){
    event.stopImmediatePropagation();
    const files = Array.from(input.files || []);
    input.value = "";
    addToBatch(files, type);
  }, true);

});


/* Make a picture smaller before uploading */

async function compressPicture(file){

  if(file.type === "image/gif"){
    return file;
  }

  try{

    const bitmap = await createImageBitmap(
      file,
      { imageOrientation: "from-image" }
    );

    const scale = Math.min(
      1,
      PICTURE_MAX_SIDE / Math.max(bitmap.width, bitmap.height)
    );

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise(function(resolve){
      canvas.toBlob(resolve, "image/jpeg", PICTURE_QUALITY);
    });

    if(!blob || blob.size >= file.size){
      return file;
    }

    const name = (file.name || "picture").replace(/\.[^.]+$/, "") + ".jpg";

    return new File([blob], name, { type: "image/jpeg" });

  }catch(error){

    console.warn("Picture could not be compressed:", error);
    return file;

  }

}


/* Send the batch one by one. The typed text goes with the first. */

sendMessage = async function(){

  if(batchSending){
    return;
  }

  if(selectedBatch.length === 0){
    return originalSendMessage();
  }

  if(sendingMessage || !chatIsReady || isRecording){
    return originalSendMessage();
  }

  batchSending = true;

  const queue = selectedBatch.slice();

  try{

    while(queue.length > 0){

      const item = queue[0];

      sendButton.disabled = true;
      sendButton.textContent = "Sending...";

      if(item.type === "image"){
        item.file = await compressPicture(item.file);
      }

      selectedMediaFile = item.file;
      selectedMediaType = item.type;

      await originalSendMessage();

      /* A successful send empties selectedMediaFile */
      if(selectedMediaFile){
        break;
      }

      queue.shift();

    }

  }finally{

    batchSending = false;
    sendButton.disabled = !chatIsReady;
    sendButton.textContent = "Send";

    /* Keep anything that was not sent, so Send can retry */
    if(queue.length > 0){
      clearSelectedMedia();
      selectedBatch = queue;
      renderBatch();
    }

  }

};
/* Send the login proof when asking for upload permission */

getImagekitAuthParameters = async function(){

  const idToken = await currentUser.getIdToken();

  const response = await fetch(IMAGEKIT_AUTH_ENDPOINT, {
    headers: { Authorization: "Bearer " + idToken }
  });

  if(!response.ok){
    throw new Error("Could not authenticate the media upload. Please try again.");
  }

  return response.json();

};
/*END-OF-PART-5*/
