import { S3Client } from "@aws-sdk/client-s3";

const { AWS_REGION, AWS_S3_BUCKET } = process.env;

if (!AWS_REGION) throw new Error("AWS_REGION env var is not set");
if (!AWS_S3_BUCKET) throw new Error("AWS_S3_BUCKET env var is not set");

const region = (AWS_REGION || "ap-south-1").trim();
const s3Config = { region };

const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim();
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim();

if (accessKeyId && secretAccessKey) {
  s3Config.credentials = {
    accessKeyId,
    secretAccessKey,
  };
}

const s3Client = new S3Client(s3Config);

export const S3_BUCKET = (AWS_S3_BUCKET || "").trim();
export default s3Client;
