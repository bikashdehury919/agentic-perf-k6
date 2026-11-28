import { Counter, Rate, Trend } from 'k6/metrics';

/** Business-level metrics. Journey durations are ACTIVE time: think time is excluded. */
export const journeyBrowseDuration = new Trend('journey_browse_duration', true);
export const journeyRateDuration = new Trend('journey_rate_duration', true);
export const pizzasRecommended = new Counter('pizzas_recommended');
export const ratingsCreated = new Counter('ratings_created');
/** A functional failure (wrong status/payload) seen by a user, tagged by endpoint name. */
export const businessErrors = new Rate('business_errors');
