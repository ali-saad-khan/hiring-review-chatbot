/** @type {import('next').NextConfig} */
export default {
  // Pre-extracted results ship with the deployment, not with the repository.
  outputFileTracingIncludes: { '/api/extract': ['./data/cache/*.json'] },
  serverExternalPackages: ['unpdf', 'exceljs'],
};
