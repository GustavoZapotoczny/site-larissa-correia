import Site from '@/components/Site';
import { clinica } from '@/content/clinica';
import { siteMetadata } from '@/lib/institutional-seo';

const title = clinica.marca + ' | Odontologia em ' + clinica.cidade;
const description = 'Odontologia estética e preventiva em ' + clinica.cidade + ', com cuidado, informação e atenção individual.';
export const metadata = { title, description, ...siteMetadata('/',title,description,'/images/icon-hero-studio.webp') };

export default function Home(){return <Site/>}
