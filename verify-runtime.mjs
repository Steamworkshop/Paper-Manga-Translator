import {getLlama} from "node-llama-cpp"
import ort from "onnxruntime-node"
import sharp from "sharp"
import {createCanvas} from "@napi-rs/canvas"
import path from "node:path"
await sharp(createCanvas(5,5).toBuffer("image/png")).metadata()
for (const model of ["LGLaMa","LGTextMask"]) {
 const session=await ort.InferenceSession.create(path.join(process.env.PAPER_MODELS,model+"-ONNX.onnx"))
 await session.release()
}
const llama=await getLlama({gpu:false,build:"never",skipDownload:true,progressLogs:false})
await llama.dispose()
console.log("Native modules OK")
