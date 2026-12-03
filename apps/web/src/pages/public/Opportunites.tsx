import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { HeroCarousel } from '@/components/hero/HeroCarousel';
import { IMAGES_CONTENU } from '@/components/public/imagesContenu';
import { Section, Text } from '@/components/ui';
import { FEUILLE_DE_ROUTE, LIBELLES, PROFILS_ACTEURS, tx } from '@/lib/contenu-public';
import { useI18n } from '@/i18n';
import { COLORS } from '@/theme';
import { TERRE, VERT } from '@/theme/agrikonnect';

/**
 * PUBLIC — Opportunités AgriKonnect Africa, vision V1 → V10 (`/public/opportunites`).
 *
 * Hero officiel, opportunités par profil d'acteur (ancres `#producteurs`,
 * `#acheteurs`, `#transporteurs`, `#universites`, `#partenaires`, ciblées par les
 * boutons « Commencer » de l'accueil), feuille de route V1 → V10 distinguant le
 * socle V1 disponible des évolutions prévues, appel à l'inscription ; pied de
 * page public (AppLayout). Parité Mobile `/opportunites`.
 */
export default function PublicOpportunites() {
  const { locale } = useI18n();
  const { hash } = useLocation();

  // Ancre ciblée depuis l'accueil : défilement vers le profil demandé.
  useEffect(() => {
    if (!hash) return;
    const cible = document.getElementById(hash.slice(1));
    cible?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash]);

  return (
    <div className="public-home">
      <HeroCarousel
        className="home-hero"
        height={440}
        intervalMs={0}
        surtitre={tx(LIBELLES.opportunitesSurtitre, locale)}
        slides={[{
          image: IMAGES_CONTENU.marche,
          titre: tx(LIBELLES.opportunitesTitre, locale),
          sousTitre: tx(LIBELLES.opportunitesSousTitre, locale),
          ctaHref: '/',
          ctaLabel: tx(LIBELLES.retourAccueil, locale),
        }]}
      />

      <Section dense>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <Text preset="h2" style={{ marginBottom: 8 }}>{tx(LIBELLES.profilsTitre, locale)}</Text>
          <Text preset="bodyMd" color={COLORS.slateGray}>{tx(LIBELLES.profilsSousTitre, locale)}</Text>
        </div>
        <div className="annuaire-grid">
          {PROFILS_ACTEURS.map((profil) => (
            <article key={profil.id} id={profil.id} className="carte-exploitation" style={{ scrollMarginTop: 96 }}>
              <div className="carte-exploitation-visuel">
                <img src={IMAGES_CONTENU[profil.image]} alt={tx(profil.titre, locale)} loading="lazy" decoding="async" />
                <span className="carte-exploitation-lieu" style={{ fontSize: 19, fontWeight: 800 }}>{tx(profil.titre, locale)}</span>
              </div>
              <div className="carte-exploitation-corps">
                <Text preset="bodyMd" color={COLORS.textPrimary} style={{ fontWeight: 600 }}>{tx(profil.accroche, locale)}</Text>
                <Rubrique titre={tx(LIBELLES.aujourdhui, locale)} couleur={VERT[700]} elements={profil.aujourdhui.map((e) => tx(e, locale))} coche />
                <Rubrique titre={tx(LIBELLES.ensuite, locale)} couleur={TERRE[700]} elements={profil.ensuite.map((e) => tx(e, locale))} />
              </div>
            </article>
          ))}
        </div>
      </Section>

      <Section dense style={{ backgroundColor: '#fbfaf6' }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <Text preset="h2" style={{ marginBottom: 8 }}>{tx(LIBELLES.feuilleDeRouteTitre, locale)}</Text>
          <Text preset="bodyMd" color={COLORS.slateGray} style={{ maxWidth: 720, margin: '0 auto' }}>{tx(LIBELLES.feuilleDeRouteSousTitre, locale)}</Text>
        </div>
        <ol className="feuille-de-route">
          {FEUILLE_DE_ROUTE.map((etape) => (
            <li key={etape.version} className={`etape-route ${etape.disponible ? 'est-disponible' : ''}`}>
              <div className="etape-route-tete">
                <span className="etape-route-version">{etape.version}</span>
                <span className="etape-route-statut">{tx(etape.disponible ? LIBELLES.disponibleMaintenant : LIBELLES.evolutionPrevue, locale)}</span>
              </div>
              <h3 className="etape-route-titre">{tx(etape.titre, locale)}</h3>
              <ul className="etape-route-points">
                {etape.points.map((point) => <li key={point.fr}>{tx(point, locale)}</li>)}
              </ul>
            </li>
          ))}
        </ol>
      </Section>

      <Section dense style={{ backgroundColor: VERT[800], textAlign: 'center' }}>
        <Text preset="h2" color={COLORS.pureWhite} style={{ marginBottom: 12 }}>{tx(LIBELLES.ctaTitre, locale)}</Text>
        <Text preset="bodyMd" color="rgba(255,255,255,.88)" style={{ maxWidth: 640, margin: '0 auto 24px' }}>{tx(LIBELLES.ctaTexte, locale)}</Text>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link className="service-open-button" to="/auth/register">{tx(LIBELLES.creerCompte, locale)} <span aria-hidden="true">→</span></Link>
          <Link className="service-open-button" to="/" style={{ background: 'transparent', border: '1px solid rgba(255,255,255,.55)' }}>{tx(LIBELLES.retourAccueil, locale)}</Link>
        </div>
      </Section>
    </div>
  );
}

function Rubrique({ titre, couleur, elements, coche = false }: { titre: string; couleur: string; elements: string[]; coche?: boolean }) {
  return (
    <div>
      <Text preset="caption" color={couleur} style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 6 }}>{titre}</Text>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
        {elements.map((element) => (
          <li key={element} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <span aria-hidden="true" style={{ color: couleur, fontWeight: 800, lineHeight: 1.5 }}>{coche ? '✓' : '→'}</span>
            <Text preset="bodySm" color={COLORS.textPrimary} style={{ lineHeight: 1.5 }}>{element}</Text>
          </li>
        ))}
      </ul>
    </div>
  );
}
