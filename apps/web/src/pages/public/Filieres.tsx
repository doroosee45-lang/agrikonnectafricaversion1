import { HeroCarousel } from '@/components/hero/HeroCarousel';
import { CartePhoto } from '@/components/public/CartePhoto';
import { IMAGES_CONTENU } from '@/components/public/imagesContenu';
import { Section } from '@/components/ui';
import { FILIERES, LIBELLES, tx } from '@/lib/contenu-public';
import { useI18n } from '@/i18n';

/**
 * PUBLIC — vue d'ensemble des filières (`/public/filieres`).
 * Hero officiel, puis les 4 filières en cartes au style Services (parité Mobile `/filieres`).
 */
export default function PublicFilieres() {
  const { locale } = useI18n();
  return (
    <div className="public-home">
      <HeroCarousel
        className="home-hero"
        height={440}
        intervalMs={0}
        surtitre={tx(LIBELLES.filieresSurtitre, locale)}
        slides={[{
          image: IMAGES_CONTENU.terres,
          titre: tx(LIBELLES.filieresTitre, locale),
          sousTitre: tx(LIBELLES.filieresSousTitre, locale),
          ctaHref: '/',
          ctaLabel: tx(LIBELLES.retourAccueil, locale),
        }]}
      />
      <Section dense>
        <div className="services-grid">
          {FILIERES.map((filiere, index) => (
            <CartePhoto
              key={filiere.slug}
              numero={index + 1}
              image={IMAGES_CONTENU[filiere.image]}
              alt={tx(filiere.titre, locale)}
              titre={tx(filiere.titre, locale)}
              resume={tx(filiere.sousTitre, locale)}
              lignesResume={4}
              vers={`/public/filieres/${filiere.slug}`}
              libelleBouton={tx(LIBELLES.decouvrir, locale)}
            />
          ))}
        </div>
      </Section>
    </div>
  );
}
