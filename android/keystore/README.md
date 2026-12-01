# Chave de assinatura para instalação direta (sideload)

`datalingo-sideload.jks` (senha `datalingo`, alias `datalingo`) é uma chave **pública de propósito**:
todo APK gerado pelo GitHub Actions sai com a MESMA assinatura, então o Obtainium (ou você)
instala atualizações por cima sem desinstalar e sem perder a carreira salva.
É a mesma chave usada nos APKs antigos do Mandato, gerados no repositório app-datalearning.

Para publicar numa loja, gere uma chave privada e configure os secrets `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`: o build passa a usá-la.
