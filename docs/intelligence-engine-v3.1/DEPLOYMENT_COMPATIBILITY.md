# Deployment compatibility

The project configuration declares Next.js and a daily job. Read-only inspection through the Vercel CLI confirmed the linked `starx-flow` project uses Node 24.x and the default build command. The Vercel documentation identifies Amazon Linux 2023 as the build image base. Local rehearsals use Linux x64 and Node 24.14.0. [Vercel build image](https://vercel.com/docs/builds/build-image) · [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

Use a deliberately staged local artifact with a manifest and Next.js tracing rather than assuming the dynamic require is traced. [Next.js output file tracing](https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
