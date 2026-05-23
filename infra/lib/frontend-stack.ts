import * as path from "path";
import { CfnOutput, Duration, Stack, StackProps } from "aws-cdk-lib";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";

export interface FrontendStackProps extends StackProps {
  apiUrl?: string;
}

export class FrontendStack extends Stack {
  constructor(scope: Construct, id: string, props?: FrontendStackProps) {
    super(scope, id, props);

    // S3 bucket for static assets
    const bucket = new s3.Bucket(this, "FrontendBucket", {
      bucketName: `telemetry-frontend-${this.account}-${this.region}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      versioned: false,
      removalPolicy: { isDefault: true } as any, // Keep bucket on stack destruction
    });

    // CloudFront distribution
    const distribution = new cloudfront.Distribution(
      this,
      "FrontendDistribution",
      {
        defaultBehavior: {
          origin: new origins.S3StaticWebsiteOrigin(bucket),
          viewerProtocolPolicy:
            cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          compress: true,
        },
        errorResponses: [
          {
            httpStatus: 404,
            responseHttpStatus: 200,
            responsePagePath: "/index.html",
            ttl: Duration.minutes(5),
          },
        ],
        defaultRootObject: "index.html",
      },
    );

    // Deploy frontend build to S3
    const frontendPath = path.join(__dirname, "..", "..", "frontend", "dist");
    new s3deploy.BucketDeployment(this, "DeployFrontend", {
      sources: [s3deploy.Source.asset(frontendPath)],
      destinationBucket: bucket,
      distribution: distribution,
      distributionPaths: ["/*"],
      memoryLimit: 512,
    });

    // Outputs
    new CfnOutput(this, "CloudFrontUrl", {
      value: `https://${distribution.distributionDomainName}`,
      description: "CloudFront distribution URL for frontend",
      exportName: "TelemetryFrontendUrl",
    });

    new CfnOutput(this, "S3BucketName", {
      value: bucket.bucketName,
      description: "S3 bucket name for frontend assets",
      exportName: "TelemetryFrontendBucket",
    });

    new CfnOutput(this, "DistributionId", {
      value: distribution.distributionId,
      description: "CloudFront distribution ID",
      exportName: "TelemetryDistributionId",
    });
  }
}
