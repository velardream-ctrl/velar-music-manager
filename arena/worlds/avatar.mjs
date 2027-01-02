// Local-only portrait utilities. No network, recognition, persistence, or original file retention.
export const PHOTO_TYPES=['image/jpeg','image/png','image/webp'];
export const MAX_PHOTO_BYTES=8*1024*1024;
export function validPhotoMeta(type,size){return PHOTO_TYPES.indexOf(type)>=0&&size>0&&size<=MAX_PHOTO_BYTES}
export function cropRect(w,h,zoom=1,x=50,y=50){if(!(w>0&&h>0&&w<=8192&&h<=8192&&w*h<=24000000))throw Error('Фото слишком большое по размеру');let z=Math.max(1,Math.min(3,Number(zoom)||1)),side=Math.min(w,h)/z;return {sx:(w-side)*Math.max(0,Math.min(100,Number(x)||0))/100,sy:(h-side)*Math.max(0,Math.min(100,Number(y)||0))/100,side}}
export function cropPortrait(img,zoom,x,y){let r=cropRect(img.naturalWidth,img.naturalHeight,zoom,x,y),canvas=document.createElement('canvas');canvas.width=canvas.height=128;let c=canvas.getContext('2d');if(!c)throw Error('Обрезка фото недоступна на этом устройстве');c.fillStyle='#182a41';c.fillRect(0,0,128,128);c.drawImage(img,r.sx,r.sy,r.side,r.side,0,0,128,128);return canvas.toDataURL('image/jpeg',.78)}
