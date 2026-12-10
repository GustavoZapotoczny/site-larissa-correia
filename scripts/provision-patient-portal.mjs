import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { localSupabase } from './admin-local-fixtures.mjs';

if(!process.stdin.isTTY||!process.stdout.isTTY){
  process.stderr.write('Use um terminal interativo local.\n');
  process.exit(1);
}
const {privileged}=localSupabase();
const terminal=createInterface({input:process.stdin,output:process.stdout});
const tty=(mode)=>execFileSync('stty',[mode],{stdio:['inherit','ignore','ignore']});
const stop=()=>{tty('echo');terminal.close();process.exit(130);};
terminal.once('SIGINT',stop);
let password='';
try{
  const email=(await terminal.question('E-mail fictício da conta: ')).trim().toLowerCase();
  if(!/^[a-z0-9][a-z0-9._+-]{2,80}@example\.invalid$/.test(email))throw new Error('Use um endereço fictício @example.invalid.');
  process.stdout.write('Senha fictícia de teste, com 14 ou mais caracteres: ');
  tty('-echo');
  try{password=await terminal.question('');}
  finally{tty('echo');process.stdout.write('\n');}
  if(password.length<14||password.length>128)throw new Error('A senha precisa ter entre 14 e 128 caracteres.');
  const {data,error}=await privileged.auth.admin.createUser({email,password,email_confirm:true});
  if(error||!data.user)throw new Error('O Auth local recusou o cadastro fictício.');
  process.stdout.write('Identificador para conferência no painel local: '+data.user.id+'\n');
}catch(error){
  process.stderr.write((error instanceof Error?error.message:'Falha no provisionamento local.')+'\n');
  process.exitCode=1;
}finally{
  password='';
  terminal.close();
}
