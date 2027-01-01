const ES_STOPWORDS = `
a al algo algun alguna algunas alguno algunos ante antes aplica aplican aplicar aquel aquella aquellas aquellos aqui asi
aun aunque bien cada casi como con contra corresponde corresponden cual cuales cualquier cuando cuanta cuantas cuanto
cuantos de debe deben deberia deberian del desde donde dos durante e el ella ellas ellos en entre era eran eres es esa
esas ese eso esos esta estaba estaban estamos estan estando estar estas este esto estos estoy fue fueron fui ha haber
habia habian habido hace hacen hacer han has hasta hay haya he hecho hemos la las le les lo los mas me mediante menos
mi mia mias mio mios misma mismas mismo mismos mucha muchas mucho muchos muy nada ni no norma normas nos nosotras
nosotros nuestra nuestras nuestro nuestros o os otra otras otro otros para pero poco pocas pocos podemos poder podria
podrian por porque puede pueden que quien quienes reg regla reglas se sea sean segun ser si sido siendo sin sino sobre
sois somos son su sus tambien tan tanto te tenemos tener tengo ti tiene tienen toda todas todo todos tu tus tuve tuvo un
una unas uno unos va vamos van vosotras vosotros vuestra vuestras vuestro vuestros y ya yo
`;

const EN_STOPWORDS = `
a about above across after again against all almost alone along already also although always am among an and another
any anybody anyone anything anyway anywhere applied applies apply are aren around as at be because been before being
below between both but by can cannot could couldn did didn do does doesn doing don done down during each either else
enough even ever every everyone everything few for from further get gets getting had hadn has hasn have haven having he
her here hers herself him himself his how however i if in inside into is isn it its itself just least less let like
made make many may me might mightn mine more most much must mustn my myself near need needn neither never no nor not
now of off often on once one only onto or other others our ours ourselves out outside over own per perhaps please
quite rather really rule rules same shall shan she should shouldn since so some someone something sometimes still such
than that the their theirs them themselves then there therefore these they this those though through thus to together
too toward towards under until up upon us use used using very via want was wasn way we well were weren what whatever
when where whether which while who whoever whole whom whose why will with within without won would wouldn yes yet you
your yours yourself yourselves
`;

function parseStopwords(source: string): ReadonlySet<string> {
  return new Set(source.trim().split(/\s+/u));
}

export const STOPWORDS_ES: ReadonlySet<string> = parseStopwords(ES_STOPWORDS);

export const STOPWORDS_EN: ReadonlySet<string> = parseStopwords(EN_STOPWORDS);

export const STOPWORDS: ReadonlySet<string> = new Set([...STOPWORDS_ES, ...STOPWORDS_EN]);
