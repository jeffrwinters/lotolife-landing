import {HttpError} from './types.ts';
export async function boundedText(message:Request|Response,limit:number){
 if(Number(message.headers.get('content-length')||0)>limit)throw new HttpError(413,'Request is too large');
 if(!message.body)return '';const reader=message.body.getReader();let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw new HttpError(413,'Request is too large');chunks.push(value);}}finally{await reader.cancel();}
 const buffer=new Uint8Array(size);let offset=0;for(const c of chunks){buffer.set(c,offset);offset+=c.length;}return new TextDecoder().decode(buffer);
}
