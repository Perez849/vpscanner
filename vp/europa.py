"""Universo europeo de las ideas por coyuntura: grandes de la zona euro (lista aproximada al Euro Stoxx 50 actual) e Ibex 35, con su sufijo de bolsa en Yahoo.
Lo usan el entrenamiento (vp/ideas_train.py) y las alertas del día (vp/ideas.py): una sola lista para que los dos miren lo mismo."""
from __future__ import annotations
import re

EURO = ('SAP.DE SIE.DE ALV.DE DTE.DE MUV2.DE MBG.DE BMW.DE VOW3.DE BAS.DE BAYN.DE IFX.DE ADS.DE DB1.DE DHL.DE RWE.DE EOAN.DE DBK.DE RHM.DE MRK.DE HEN3.DE CBK.DE '
        'MC.PA OR.PA RMS.PA TTE.PA SAN.PA AI.PA SU.PA BNP.PA CS.PA SAF.PA EL.PA DG.PA KER.PA BN.PA GLE.PA ACA.PA ENGI.PA CAP.PA RI.PA ORA.PA AIR.PA '
        'ASML.AS INGA.AS AD.AS PRX.AS HEIA.AS PHIA.AS WKL.AS ADYEN.AS MT.AS ENEL.MI ENI.MI ISP.MI UCG.MI RACE.MI G.MI STLAM.MI ABI.BR KBC.BR NOKIA.HE NDA-FI.HE '
        'LDO.MI HO.PA LHA.DE AF.PA').split()
ES = ('ACS.MC ACX.MC AENA.MC AMS.MC ANA.MC ANE.MC BBVA.MC BKT.MC CABK.MC CLNX.MC COL.MC ELE.MC ENG.MC FDR.MC FER.MC GRF.MC IAG.MC IBE.MC IDR.MC ITX.MC '
      'LOG.MC MAP.MC MRL.MC MTS.MC NTGY.MC PUIG.MC RED.MC REP.MC ROVI.MC SAB.MC SAN.MC SCYR.MC SLR.MC TEF.MC UNI.MC MEL.MC').split()
# Ampliación (diciembre de 2026): más empresas de la zona euro y del Mercado Continuo, en todos los sectores. No entran en la media de las grandes (EURO + ES),
# que sigue siendo la referencia de los estudios; se miden frente a ella, y sirven para encontrar más casos y más ideas fuera de las 50 de siempre.
AMPLIA = ('ENR.DE DTG.DE VNA.DE ZAL.DE BEI.DE SHL.DE P911.DE PUM.DE CON.DE HNR1.DE FRE.DE MTX.DE SY1.DE HEI.DE DHER.DE QIA.DE BNR.DE HOT.DE EVK.DE KGX.DE NDX1.DE SRT3.DE TUI1.DE FME.DE G1A.DE LEG.DE TLX.DE '
          'SGO.PA VIE.PA ML.PA RNO.PA PUB.PA CA.PA ERF.PA EN.PA RXL.PA BVI.PA LR.PA ALO.PA AC.PA FGR.PA SW.PA TEP.PA RCO.PA AM.PA GTT.PA SPIE.PA NEX.PA ENX.PA VIV.PA STMPA.PA DSY.PA '
          'PRY.MI MB.MI BAMI.MI BMPS.MI SRG.MI TRN.MI MONC.MI CPR.MI TIT.MI FBK.MI BPE.MI PST.MI A2A.MI IG.MI AMP.MI IVG.MI PIRC.MI TEN.MI SPM.MI HER.MI BZU.MI '
          'AKZA.AS RAND.AS NN.AS ASRNL.AS IMCD.AS KPN.AS ABN.AS UMG.AS AGN.AS SBMO.AS UCB.BR SOLB.BR AGS.BR ACKB.BR GBLB.BR ELI.BR UMI.BR DIE.BR '
          'GALP.LS EDP.LS EDPR.LS JMT.LS BCP.LS RYA.IR BIRG.IR A5G.IR KRZ.IR KRX.IR KNEBV.HE UPM.HE FORTUM.HE SAMPO.HE NESTE.HE STERV.HE WRT1V.HE ELISA.HE ORNBV.HE '
          'CIE.MC VIS.MC EBRO.MC ALM.MC PHM.MC FAE.MC TRE.MC ENC.MC GEST.MC A3M.MC CAF.MC TUB.MC OHLA.MC LDA.MC DOM.MC GRE.MC PSG.MC EDR.MC FCC.MC VID.MC MVC.MC DIA.MC ATRY.MC').split()
IDX = ['^STOXX50E', '^IBEX']
MACRO = ['TTF=F', 'EURUSD=X']                       # gas europeo (desde 2017) y euro frente al dólar: solo para el entrenamiento

# Sector de cada valor (a mano), para las preguntas de competidoras y contagio, como la subindustria GICS en EE. UU.
SECTOR = {}
MISMA = {'MTS.MC': 'MT.AS'}                       # la misma empresa en dos bolsas (ArcelorMittal): cuenta una vez en la media europea y no es competidora de sí misma
for _sec, _vals in {
    'banca': 'BNP.PA GLE.PA ACA.PA INGA.AS ISP.MI UCG.MI DBK.DE CBK.DE KBC.BR NDA-FI.HE SAN.MC BBVA.MC CABK.MC SAB.MC BKT.MC UNI.MC',
    'seguros': 'ALV.DE MUV2.DE CS.PA G.MI MAP.MC',
    'eléctricas y gas': 'ENEL.MI ENGI.PA RWE.DE EOAN.DE IBE.MC ELE.MC NTGY.MC RED.MC ENG.MC ANE.MC SLR.MC',
    'petróleo': 'TTE.PA ENI.MI REP.MC',
    'automóvil': 'MBG.DE BMW.DE VOW3.DE STLAM.MI RACE.MI',
    'lujo y moda': 'MC.PA RMS.PA KER.PA EL.PA OR.PA ADS.DE ITX.MC PUIG.MC',
    'telecomunicaciones': 'DTE.DE ORA.PA TEF.MC CLNX.MC NOKIA.HE',
    'tecnología y chips': 'SAP.DE ASML.AS IFX.DE CAP.PA ADYEN.AS PRX.AS WKL.AS IDR.MC',
    'industria': 'SIE.DE SU.PA AIR.PA SAF.PA DHL.DE PHIA.AS FDR.MC',
    'defensa': 'RHM.DE LDO.MI HO.PA',
    'construcción e infraestructuras': 'DG.PA ACS.MC FER.MC SCYR.MC AENA.MC ANA.MC',
    'farmacia y química': 'SAN.PA BAYN.DE MRK.DE BAS.DE AI.PA HEN3.DE GRF.MC ROVI.MC',
    'alimentación y bebidas': 'BN.PA RI.PA HEIA.AS ABI.BR AD.AS',
    'turismo y viajes': 'IAG.MC LHA.DE AF.PA MEL.MC AMS.MC',
    'acero': 'MT.AS ACX.MC MTS.MC',
    'inmobiliario': 'COL.MC MRL.MC',
    'distribución': 'LOG.MC',
    'bolsas': 'DB1.DE',
}.items():
    for _v in _vals.split():
        SECTOR[_v] = _sec
for _sec, _vals in {                                # los de la ampliación
    'banca': 'BAMI.MI BMPS.MI MB.MI FBK.MI BPE.MI ABN.AS BCP.LS BIRG.IR A5G.IR',
    'seguros': 'NN.AS ASRNL.AS AGN.AS SAMPO.HE AGS.BR TLX.DE HNR1.DE LDA.MC PST.MI',
    'eléctricas y gas': 'SRG.MI TRN.MI A2A.MI IG.MI HER.MI ELI.BR EDP.LS EDPR.LS FORTUM.HE VIE.PA GRE.MC',
    'petróleo': 'GALP.LS NESTE.HE TEN.MI SPM.MI SBMO.AS GTT.PA',
    'automóvil': 'P911.DE CON.DE DTG.DE RNO.PA ML.PA PIRC.MI IVG.MI CIE.MC GEST.MC',
    'lujo y moda': 'PUM.DE ZAL.DE BEI.DE MONC.MI',
    'telecomunicaciones': 'TIT.MI KPN.AS ELISA.HE',
    'medios': 'PUB.PA VIV.PA UMG.AS A3M.MC',
    'tecnología y chips': 'STMPA.PA DSY.PA DHER.DE',
    'industria': 'ENR.DE MTX.DE G1A.DE KGX.DE NDX1.DE ALO.PA SPIE.PA NEX.PA RXL.PA LR.PA KNEBV.HE WRT1V.HE PRY.MI CAF.MC TRE.MC VID.MC',
    'defensa': 'AM.PA',
    'construcción e infraestructuras': 'SGO.PA EN.PA FGR.PA HOT.DE FCC.MC OHLA.MC KRX.IR',
    'materiales': 'HEI.DE BZU.MI UPM.HE STERV.HE ENC.MC TUB.MC UMI.BR',
    'farmacia y química': 'SHL.DE FRE.DE FME.DE QIA.DE SY1.DE EVK.DE BNR.DE AKZA.AS IMCD.AS UCB.BR SOLB.BR AMP.MI ORNBV.HE PHM.MC FAE.MC ALM.MC ERF.PA ATRY.MC SRT3.DE',
    'alimentación y bebidas': 'CPR.MI RCO.PA KRZ.IR EBRO.MC VIS.MC',
    'turismo y viajes': 'TUI1.DE AC.PA RYA.IR EDR.MC',
    'inmobiliario': 'VNA.DE LEG.DE MVC.MC',
    'distribución': 'DIA.MC CA.PA JMT.LS',
    'bolsas': 'ENX.PA',
    'servicios': 'TEP.PA SW.PA BVI.PA PSG.MC RAND.AS DOM.MC',
    'sociedades de cartera': 'GBLB.BR ACKB.BR DIE.BR',
}.items():
    for _v in _vals.split():
        SECTOR[_v] = _sec


def is_eu(sym: str) -> bool:
    return sym in IDX or sym in MACRO or bool(re.search(r'\.(DE|PA|AS|MI|MC|BR|HE|LS|IR)$', sym))
