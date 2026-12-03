import type { ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';

import { HeroCarousel } from '@/components/hero/HeroCarousel';
import { CartePhoto } from '@/components/public/CartePhoto';
import { IMAGES_CONTENU } from '@/components/public/imagesContenu';
import { Card, Section, Text } from '@/components/ui';
import { FILIERES, LIBELLES, trouverFiliere, tx } from '@/lib/contenu-public';
import { useI18n } from '@/i18n';
import { COLORS } from '@/theme';
import { TERRE, VERT } from '@/theme/agrikonnect';

/**
 * PUBLIC — page de lecture d'une filière (`/public/filieres/:slug`).
 *
 * Hero officiel (« Filière agricole », retour à l'accueil), présentation et
 * enjeux, apports réels de la V1 (et ce qu'elle ne couvre pas encore), fiches
 * pratiques avec « Créer mon exploitation dans cette filière », navigation vers
 * les autres filières ; pied de page public (AppLayout). Parité Mobile `/filieres/:slug`.
 */
export default function PublicFiliere() {
  const { locale } = useI18n();
  const { slug } = useParams<{ slug: string }>();
  const filiere = trouverFiliere(slug);
  if (!filiere) return <Navigate to="/public/filieres" replace />;
  const autres = FILIERES.filter((f) => f.slug !== filiere.slug);

  return (
    <div className="public-home">
      <HeroCarousel
        className="home-hero"
        height={440}
        intervalMs={0}
        surtitre={tx(LIBELLES.filiereSurtitre, locale)}
        slides={[{
          image: IMAGES_CONTENU[filiere.image],
          titre: tx(filiere.titre, locale),
          sousTitre: tx(filiere.sousTitre, locale),
          ctaHref: '/',
          ctaLabel: tx(LIBELLES.retourAccueil, locale),
        }]}
      />

      <Section dense>
        <div className="fiche-grid">
          <Bloc titre={tx(LIBELLES.presentation, locale)}>
            {filiere.presentation.map((paragraphe, i) => (
              <Text key={i} preset="bodyMd" color={COLORS.textPrimary} style={{ lineHeight: 1.8, marginBottom: 12 }}>{tx(paragraphe, locale)}</Text>
            ))}
          </Bloc>
          <Bloc titre={tx(LIBELLES.enjeux, locale)}>
            <Liste elements={filiere.enjeux.map((e) => tx(e, locale))} puce={TERRE[600]} />
          </Bloc>
        </div>

        <div style={{ marginTop: 24 }}>
          <Bloc titre={tx(LIBELLES.apportsV1, locale)} fond={VERT[50]}>
            <Liste elements={filiere.apportsV1.map((e) => tx(e, locale))} puce={VERT[700]} coche />
            {filiere.limiteV1 ? (
              <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: 12, borderLeft: `4px solid ${TERRE[600]}`, background: '#fff' }}>
                <Text preset="caption" color={TERRE[700]} style={{ fontWeight: 700, marginBottom: 4 }}>{tx(LIBELLES.limiteV1, locale)}</Text>
                <Text preset="bodySm" color={COLORS.textPrimary} style={{ lineHeight: 1.7 }}>{tx(filiere.limiteV1, locale)}</Text>
              </div>
            ) : null}
          </Bloc>
        </div>
      </Section>

      <Section dense>
        <Text preset="h2" style={{ marginBottom: 8 }}>{tx(LIBELLES.fichesPratiques, locale)}</Text>
        {filiere.slug === 'vegetales' || filiere.slug === 'perennes-transformation' ? (
          <Text preset="caption" color={COLORS.slateGray} style={{ marginBottom: 20 }}>{tx(LIBELLES.sourceReperes, locale)}</Text>
        ) : <div style={{ height: 12 }} />}
        <div className="annuaire-grid">
          {filiere.speculations.map((speculation) => (
            <article key={speculation.slug} className="carte-exploitation">
              <div className="carte-exploitation-visuel">
                <img src={IMAGES_CONTENU[speculation.image]} alt={tx(speculation.nom, locale)} loading="lazy" decoding="async" />
                <span className="carte-exploitation-lieu" style={{ fontSize: 20, fontWeight: 800 }}>{tx(speculation.nom, locale)}</span>
              </div>
              <div className="carte-exploitation-corps">
                <Text preset="bodyMd" color={COLORS.textPrimary} style={{ lineHeight: 1.6 }}>{tx(speculation.resume, locale)}</Text>
                <Liste elements={speculation.reperes.map((r) => tx(r, locale))} puce={VERT[700]} compacte />
                <Link className="service-open-button carte-exploitation-bouton" to="/auth/register">
                  {tx(LIBELLES.creerExploitation, locale)} <span aria-hidden="true">→</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      </Section>

      <Section dense style={{ backgroundColor: '#fbfaf6' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <Text preset="h2">{tx(LIBELLES.autresFilieres, locale)}</Text>
          <Link to="/public/filieres" style={{ color: VERT[700], fontWeight: 700 }}>{tx(LIBELLES.retourFilieres, locale)}</Link>
        </div>
        <div className="services-grid">
          {autres.map((f) => (
            <CartePhoto
              key={f.slug}
              image={IMAGES_CONTENU[f.image]}
              alt={tx(f.titre, locale)}
              titre={tx(f.titre, locale)}
              resume={tx(f.sousTitre, locale)}
              vers={`/public/filieres/${f.slug}`}
              libelleBouton={tx(LIBELLES.decouvrir, locale)}
            />
          ))}
        </div>
      </Section>
    </div>
  );
}

function Bloc({ titre, children, fond }: { titre: string; children: ReactNode; fond?: string }) {
  return (
    <Card tone="white" style={{ height: '100%', ...(fond ? { background: fond } : {}) }}>
      <Text preset="h3" style={{ marginBottom: 14 }}>{titre}</Text>
      {children}
    </Card>
  );
}

function Liste({ elements, puce, coche = false, compacte = false }: { elements: string[]; puce: string; coche?: boolean; compacte?: boolean }) {
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: compacte ? 6 : 10 }}>
      {elements.map((element) => (
        <li key={element} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <span aria-hidden="true" style={{ color: puce, fontWeight: 800, lineHeight: 1.6 }}>{coche ? '✓' : '•'}</span>
          <Text preset={compacte ? 'bodySm' : 'bodyMd'} color={COLORS.textPrimary} style={{ lineHeight: 1.6 }}>{element}</Text>
        </li>
      ))}
    </ul>
  );
}
