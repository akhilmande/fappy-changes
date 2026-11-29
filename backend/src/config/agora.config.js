

const agoraConfig = Object.freeze({
    appId: process.env.AGORA_APP_ID,
    appCertificate: process.env.AGORA_APP_CERTIFICATE,
    tokenExpireSeconds: parseInt(
      process.env.AGORA_TOKEN_EXPIRE_SECONDS || "3600",
      10
    ),
  });
  
  if (!agoraConfig.appId) {
    throw new Error(
      "AGORA_APP_ID is missing. Check your backend/.env file."
    );
  }
  
  if (!agoraConfig.appCertificate) {
    throw new Error(
      "AGORA_APP_CERTIFICATE is missing. Check your backend/.env file."
    );
  }
  if (
    isNaN(agoraConfig.tokenExpireSeconds) ||
    agoraConfig.tokenExpireSeconds < 60 ||
    agoraConfig.tokenExpireSeconds > 86400
  ) {
    throw new Error(
      `AGORA_TOKEN_EXPIRE_SECONDS must be between 60 and 86400. Got: ${agoraConfig.tokenExpireSeconds}`
    );
  }
  
  export default agoraConfig;