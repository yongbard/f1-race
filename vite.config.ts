import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/client',
  envDir: '../..', // .env.local 은 프로젝트 맨 위에 둔다
  base: '/f1-race/',
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    // 관리자 페이지는 메뉴에 없는 별도 주소 (admin.html)
    rollupOptions: { input: { main: 'src/client/index.html', admin: 'src/client/admin.html' } },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.test.ts'],
    root: 'src',
    testTimeout: 120_000,
    // 로컬 PC 코어의 절반까지만 쓴다
    poolOptions: {
      threads: { maxThreads: 10, minThreads: 1 },
      forks: { maxForks: 10, minForks: 1 },
    },
  },
});
