import tseslint from 'typescript-eslint';
export default [...tseslint.configs.recommended,{files:['**/*.{ts,tsx,mts,mjs}'],rules:{complexity:['warn',10]}}];
